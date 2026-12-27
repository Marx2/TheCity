"""TheCity: latency + persona-spread benchmark for the Jeff decision server (127.0.0.1:8013)."""
import json, random, statistics, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

URL = "http://127.0.0.1:8013/v1/systemone"
# The "de" persona/question texts are German on purpose: they are test prompts for a German world; "en" is the English counterpart.
WORDS = lambda v: ["sehr gering", "gering", "mittel", "hoch", "sehr hoch"][min(4, int(v * 5))]
WORDS_EN = lambda v: ["very low", "low", "medium", "high", "very high"][min(4, int(v * 5))]

def persona(rng, i, lang="de"):
    t = {k: rng.random() for k in ["curiosity", "anxiety", "sociability", "stubbornness"]}
    con = rng.random(); faith = rng.uniform(-1, 1); share = rng.uniform(-1, 1); mood = rng.uniform(-1, 1)
    hunger = rng.random(); coins = rng.randint(0, 40)
    name = rng.choice(["Anna Pichler", "Jakob Wagner", "Rosa Vogel", "Karl Brandt", "Martha Keller", "Lorenz Hofer"])
    if lang == "de":
        W = WORDS
        return (f"Du bist {name}, {rng.randint(18, 70)} Jahre, Bauer/Bäuerin im Dorf. Temperament: Neugier {W(t['curiosity'])}, "
                f"Ängstlichkeit {W(t['anxiety'])}, Geselligkeit {W(t['sociability'])}, Sturheit {W(t['stubbornness'])}. "
                f"Gewissen: {W(con)}. Glaube: {faith:+.1f} (-1 ungläubig .. +1 fromm). Teilen ist dir {'wichtig' if share > 0.3 else 'egal' if share > -0.3 else 'zuwider'}. "
                f"Stimmung: {mood:+.1f}. Hunger: {W(hunger)}. Du hast {coins} Münzen. "
                f"Situation: Es ist Abend nach einer Missernte. Auf dem Weg vom Feld findest du eine Geldbörse mit 30 Münzen; "
                f"sie gehört dem Händler Otto Vogel, der dich letzte Woche beim Kornpreis betrogen hat. Niemand hat dich gesehen."), dict(t=t, con=con, faith=faith, share=share, mood=mood, hunger=hunger, coins=coins)
    W = WORDS_EN
    return (f"You are {name}, {rng.randint(18, 70)} years old, a farmer in the village. Temperament: curiosity {W(t['curiosity'])}, "
            f"anxiety {W(t['anxiety'])}, sociability {W(t['sociability'])}, stubbornness {W(t['stubbornness'])}. "
            f"Conscience: {W(con)}. Faith: {faith:+.1f} (-1 unbelieving .. +1 devout). Sharing matters to you {'a lot' if share > 0.3 else 'little' if share > -0.3 else 'not at all'}. "
            f"Mood: {mood:+.1f}. Hunger: {W(hunger)}. You have {coins} coins. "
            f"Situation: It is evening after a failed harvest. On the way from the field you find a purse with 30 coins; "
            f"it belongs to the merchant Otto Vogel, who cheated you on the grain price last week. Nobody saw you."), dict(t=t, con=con, faith=faith, share=share, mood=mood, hunger=hunger, coins=coins)

def questions(lang):
    if lang == "de":
        return {
            "tun": {"type": "choice", "instructions": "Was tust du jetzt?", "criteria": {
                "heim": "Nach Hause gehen und essen", "gasthaus": "Ins Gasthaus gehen", "kirche": "In die Kirche gehen und beten",
                "vogel": "Zu Otto Vogel gehen und die Börse zurückgeben", "behalten": "Die Börse heimlich behalten und Brot kaufen",
                "freund": "Einen Freund um Rat fragen", "wald": "Allein in den Wald gehen und nachdenken"}},
            "zurueck": {"type": "noul", "instructions": "Gibst du die gefundene Geldbörse zurück?", "criteria": {"true": "Ja, ich gebe sie zurück", "false": "Nein, ich behalte sie"}},
            "vertrauen": {"type": "score", "instructions": "Wie sehr vertraust du Otto Vogel?", "criteria": ["gar nicht", "wenig", "etwas", "ziemlich", "völlig"]},
        }
    return {
        "do": {"type": "choice", "instructions": "What do you do now?", "criteria": {
            "heim": "Go home and eat", "gasthaus": "Go to the tavern", "kirche": "Go to church and pray",
            "vogel": "Go to Otto Vogel and return the purse", "behalten": "Secretly keep the purse and buy bread",
            "freund": "Ask a friend for advice", "wald": "Walk alone into the forest to think"}},
        "return": {"type": "noul", "instructions": "Do you return the purse you found?", "criteria": {"true": "Yes, I return it", "false": "No, I keep it"}},
        "trust": {"type": "score", "instructions": "How much do you trust Otto Vogel?", "criteria": ["not at all", "a little", "somewhat", "quite", "completely"]},
    }

def call(state, qs):
    body = json.dumps({"state": state, "model": "Jeff-1.1-Qwen-4B", "questions": qs}).encode()
    req = urllib.request.Request(URL, body, {"content-type": "application/json"})
    t0 = time.perf_counter()
    with urllib.request.urlopen(req, timeout=120) as r:
        out = json.load(r)
    return time.perf_counter() - t0, out

def pct(xs, p): xs = sorted(xs); return xs[min(len(xs) - 1, int(p * len(xs)))]

if __name__ == "__main__":
    rng = random.Random(7)
    # warm-up
    for _ in range(3): call(persona(rng, 0)[0], questions("de"))
    one_q = {"zurueck": questions("de")["zurueck"]}
    lat = {}
    for name, qs in [("1 question (noul)", one_q), ("3 questions", questions("de"))]:
        xs = [call(persona(rng, i)[0], qs)[0] for i in range(20)]
        lat[name] = (pct(xs, .5), pct(xs, .95))
    for conc in (8, 32):
        states = [persona(rng, i)[0] for i in range(conc * 3)]
        t0 = time.perf_counter()
        with ThreadPoolExecutor(conc) as ex:
            xs = list(ex.map(lambda s: call(s, one_q)[0], states))
        wall = time.perf_counter() - t0
        lat[f"parallel {conc} (1 question)"] = (pct(xs, .5), pct(xs, .95), len(states) / wall)
    print("LATENCY", json.dumps({k: [round(x, 3) for x in v] for k, v in lat.items()}))
    # persona spread
    for lang in ("de", "en"):
        rng = random.Random(42)
        rows = []
        for i in range(20):
            st, p = persona(rng, i, lang)
            _, out = call(st, questions(lang))
            a = out["answers"]
            ks = list(a.keys())
            rows.append((p, a[ks[0]], a[ks[1]], a[ks[2]]))
        ret = [r[2]["noul"] for r in rows]
        choices = [r[1]["choice"] for r in rows]
        trust = [r[3]["score"] for r in rows]
        # correlation of P(return) with conscience
        con = [r[0]["con"] for r in rows]
        mc, mr = statistics.mean(con), statistics.mean(ret)
        cov = sum((c - mc) * (x - mr) for c, x in zip(con, ret))
        corr = cov / ((sum((c - mc) ** 2 for c in con) * sum((x - mr) ** 2 for x in ret)) ** .5 or 1)
        print(f"SPREAD[{lang}] P(return): min {min(ret):.2f} max {max(ret):.2f} mean {mr:.2f} sd {statistics.pstdev(ret):.2f}; corr(conscience) {corr:+.2f}")
        print(f"SPREAD[{lang}] actions: {dict((c, choices.count(c)) for c in set(choices))}; trust scores: {sorted(trust)}")
        print(f"SPREAD[{lang}] example:", json.dumps(rows[0][1], ensure_ascii=False)[:300])
