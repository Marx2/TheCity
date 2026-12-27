# Clean brain:dialogue captures (Gemma) -> train/val/test JSONL for distillation
import os as _os
ROOT = _os.environ.get("THECITY_ROOT") or _os.path.abspath(_os.path.join(_os.path.dirname(__file__), "../../.."))
import json, re, random, collections, sys
SRC = ROOT + "/data/llm-capture.jsonl"
OUT = ROOT + "/ai/distill/data"
SHORT_SYS = "Dorfdialog als JSON."
random.seed(42)
stats = collections.Counter()
recs, seen = [], set()
for l in open(SRC, encoding="utf8"):
    if not l.strip(): continue
    try: r = json.loads(l)
    except Exception: continue
    if r.get("tag") != "brain:dialogue" or r.get("status") != "ok" or r.get("model") != "gemma-4-26b" or not r.get("out"): continue
    stats["raw"] += 1
    key = r["req"]["messages"][1]["content"]
    if key in seen: stats["dup"] += 1; continue
    seen.add(key); recs.append(r)
random.shuffle(recs)
test, pool = recs[:300], recs[300:]

def strip_fence(s):
    s = s.strip()
    s = re.sub(r"^```(?:json)?\s*", "", s); s = re.sub(r"\s*```\s*$", "", s)
    return s.strip()

def ngram_loop(t, n=3, k=3):
    w = t.lower().split(); c = collections.Counter(tuple(w[i:i+n]) for i in range(len(w)-n+1))
    return any(v >= k for v in c.values())

def clean(r):
    if r.get("finish") == "length": return "length", None
    u = r["req"]["messages"][1]["content"]
    # the captured training prompts are German: the village model was trained on German
    want = int((re.search(r"Schreibe (\d+) Zeilen", u) or [0, 0])[1])
    planned = (re.search(r"Vorgegebener Ausgang: (\w+)", u) or [None, None])[1]
    na = (re.search(r"A \(([^)]+)\) beginnt", u) or [None, ""])[1].lower()
    nb = (re.search(r"dann B \(([^)]+)\)", u) or [None, ""])[1].lower()
    fa = (re.search(r"Person A = [^:]+:\n([^,]+),", u) or [None, ""])[1].lower()
    fb = (re.search(r"Person B = [^:]+:\n([^,]+),", u) or [None, ""])[1].lower()
    try: j = json.loads(strip_fence(r["out"]))
    except Exception: return "json", None
    z = j.get("zeilen") if isinstance(j, dict) else None
    if not isinstance(z, list) or len(z) < 2: return "few", None
    lines = []
    for k, x in enumerate(z):
        if not isinstance(x, dict): return "json", None
        w = str(x.get("wer", "")).strip().lower(); t = re.sub(r"\s+", " ", str(x.get("text", ""))).strip()
        who = "A" if w in ("a", na, fa) and na != nb else "B" if w in ("b", nb, fb) and na != nb else ("A" if w == "a" else "B" if w == "b" else None)
        if who is None: return "speaker_unknown", None
        if len(t) > 140: return "long", None
        if len(t) < 2: return "empty", None
        lines.append({"wer": who, "text": t})
    if any(l["wer"] != ("A" if k % 2 == 0 else "B") for k, l in enumerate(lines)): return "alternation", None
    texts = [l["text"].lower() for l in lines]
    if len(set(texts)) < len(texts) or any(ngram_loop(t) for t in texts): return "loop", None
    if want and len(lines) != want: return "linecount", None
    a = j.get("ausgang")
    if a not in ("einigung", "streit", "trost", "neutral"): return "outcome_invalid", None
    if planned and planned != "neutral" and a != planned: return "outcome_mismatch", None
    # self-address: speaker names own first name followed by , ! ?
    for l in lines:
        own = na if l["wer"] == "A" else nb
        if own and re.search(r"\b" + re.escape(own) + r"\b[,!?]", l["text"], re.I): return "self_address", None
    tgt = json.dumps({"zeilen": lines, "ausgang": a}, ensure_ascii=False, separators=(",", ":"))
    return "ok", tgt

train = []
for r in pool:
    why, tgt = clean(r); stats["drop_" + why if why != "ok" else "ok"] += 1
    if tgt:
        train.append({"messages": [{"role": "system", "content": SHORT_SYS}, {"role": "user", "content": r["req"]["messages"][1]["content"]}, {"role": "assistant", "content": tgt}]})
# dedupe identical targets
st = set(); tr2 = []
for x in train:
    k = x["messages"][2]["content"]
    if k in st: stats["drop_dup_target"] += 1; continue
    st.add(k); tr2.append(x)
val = tr2[:200]; tr = tr2[200:]
def dump(p, xs):
    with open(p, "w", encoding="utf8") as f:
        for x in xs: f.write(json.dumps(x, ensure_ascii=False) + "\n")
dump(f"{OUT}/train.jsonl", tr); dump(f"{OUT}/val.jsonl", val)
dump(f"{OUT}/test.jsonl", [{"system": r["req"]["messages"][0]["content"], "user": r["req"]["messages"][1]["content"], "max_tokens": r["req"]["max_tokens"], "temperature": r["req"]["temperature"], "gemma_out": r["out"], "gemma_ms": r.get("ms"), "gemma_finish": r.get("finish"), "gemma_outtok": (r.get("usage") or {}).get("completion_tokens", 0)} for r in test])
stats["train"] = len(tr); stats["val"] = len(val); stats["test"] = len(test); stats["pool_after_test"] = len(pool); stats["unique_prompts"] = len(recs)
print(json.dumps(stats, indent=1))
json.dump(stats, open(f"{OUT}/stats.json", "w"), indent=1)
