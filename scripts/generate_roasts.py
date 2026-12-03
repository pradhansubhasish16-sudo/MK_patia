# -*- coding: utf-8 -*-
import base64
import json
import os
import sys
from pathlib import Path
from dotenv import load_dotenv
from sarvamai import SarvamAI

load_dotenv()

client = SarvamAI(api_subscription_key=os.environ["SARVAM_API_KEY"])
OUT_DIR = Path("public/assets/audio/roasts")
OUT_DIR.mkdir(parents=True, exist_ok=True)

# Wider pace & temperature spread so each fighter sounds unmistakably different
VOICES = {
    "hondu":   {"speaker": "shubh",  "pace": 1.12, "temperature": 0.85},  # Slick fast salesman
    "pig":     {"speaker": "aditya", "pace": 0.92, "temperature": 0.85},  # Heavy booming brawler
    "chatta":  {"speaker": "rohan",  "pace": 1.22, "temperature": 0.95},  # Hyperactive loud troll
    "padhy":   {"speaker": "rahul",  "pace": 0.95, "temperature": 0.95},  # Tipsy dramatic lawyer
    "pullock": {"speaker": "anand",  "pace": 0.78, "temperature": 0.65},  # Slow sleepy MBA zen
}

# Each entry: (spoken Odia/English mix for Sarvam TTS, on-screen Roastality subtitle)
ROASTS = {
    # 1. HONDU — Slick Cocky Salesman
    "hondu_vs_pig": (
        "ଓହୋ ଘୁଷୁରୀ! ତୋ ଠୁ ବଡ଼ ବଡ଼ client ମୁଁ ଦୁଇ ମିନିଟରେ ପଟେଇ ଦିଏ... ଯା, ଟୋପି ସମ୍ଭାଳ୍!",
        "Oho Ghushuree! To thu bada bada client mu dui minute re patei diye... jaa, topi sambhal!",
    ),
    "hondu_vs_chatta": (
        "ଆବେ ଚଟ୍ଟା, ଏତେ ପାଟି କରୁଥିଲୁ, ହେଲେ ମୋ sales pitch ଆଗରେ ତୋ battery down!",
        "Abe Chatta, ete pati karuthilu, hele mo sales pitch aagare to battery down!",
    ),
    "hondu_vs_padhy": (
        "ଆରେ ଓକିଲ ବାବୁ ପାଢ଼ୀ! court ରେ ତାରିଖ ମାଗିବୁ, ଏଠି ତୋ case free ରେ close!",
        "Aare okila babu Padhy! Court re tarikha maagibu, ethi to case FREE re close!",
    ),
    "hondu_vs_pullock": (
        "ହା ହା ପୁଲକ୍! ତୋ MBA degree ବିକ୍ରି କରିଦେ... ନିଦରୁ ଉଠିବା ଆଗରୁ deal close!",
        "Ha ha Pullock! To MBA degree bikri karide... nidaru uthiba aagaru deal close!",
    ),

    # 2. GHUSHUREE (PIG) — Booming Street Dada
    "pig_vs_hondu": (
        "ଆବେ ହୋଣ୍ଡୁ! ତୋ cold call ବନ୍ଦ କର୍... ମୋ ଗୋଟେ ଧକ୍କାରେ ତୋ network ଉଡ଼ିଗଲା!",
        "Abe Hondu! To cold call band kar... mo gote dhakkare to network udigala!",
    ),
    "pig_vs_chatta": (
        "ହା ହା ହା! ଚଟ୍ଟା, ପାଟି ବହୁତ ବଡ଼ ଥିଲା ନା? ଗୋଟେ ମୁଥରେ Crocs ଛାଡ଼ି ପଳେଇଲୁ!",
        "Ha ha ha! Chatta, pati bahut bada thila na? Gote muthare Crocs chhadi paleilu!",
    ),
    "pig_vs_padhy": (
        "ଧତ୍ ପାଢ଼ୀ! Sonu Da Poison ନୁହେଁ, ତୁ Sonu Da ପାଣି! ଯା, peg ମାରି ଶୋଇପଡ଼!",
        "Dhat Padhy! Sonu Da Poison nuhen, tu Sonu Da PANI! Jaa, peg maari soipada!",
    ),
    "pig_vs_pullock": (
        "ଆବେ ପୁଲକ୍! ତୁ ଏମିତି ବି ଆକାଶରେ ଉଡ଼ୁଥିଲୁ, ମୁଁ ତୋତେ ସିଧା ଚନ୍ଦ୍ରକୁ ପଠେଇ ଦେଲି!",
        "Abe Pullock! Tu emiti bi aakashare uduthilu, mu tote sidha chandraku pathei deli!",
    ),

    # 3. CHATTA — Hyperactive Patia Troll
    "chatta_vs_hondu": (
        "ହେ ହେ ହେ ହୋଣ୍ଡୁ! ଏଇଟା ତୋ Boom Dance ନା ପିମ୍ପୁଡ଼ି ନାଚ? ମୋ Crocs ଆଗରେ fail!",
        "He he he Hondu! Eita to Boom Dance na pimpudi naacha? Mo Crocs aagare FAIL!",
    ),
    "chatta_vs_pig": (
        "ଆରେ ଘୁଷୁରୀ! ଏତେ ବଡ଼ ଦେହ ନେଇ କଣ କରିବୁ? ମୋ ଗୋଟେ ଚାପୁଡ଼ାରେ puncture ହେଇଗଲୁ!",
        "Aare Ghushuree! Ete bada deha nei kana karibu? Mo gote chapudare puncture heigalu!",
    ),
    "chatta_vs_padhy": (
        "ଓହୋ ପାଢ଼ୀ ଭାଇ! ଏବେ କଣ ବାହାନା କରିବୁ? button spam, ନା WiFi slow ଥିଲା?",
        "Oho Padhy bhai! Ebe kana bahana karibu? Button spam, na Wi-Fi slow thila?",
    ),
    "chatta_vs_pullock": (
        "ଆବେ ପୁଲକ୍, ତୁ fight କରୁଛୁ ନା slow motion reel ବନଉଛୁ? ଜଲଦି ଚପଲ ପିନ୍ଧି ଘରକୁ ପଳା!",
        "Abe Pullock, tu fight karuchhu na slow-motion reel banauchhu? Jaldi chapala pindhi gharaku pala!",
    ),

    # 4. PADHY — Tipsy Khalia Advocate + Toxic Gamer
    "padhy_vs_hondu": (
        "Objection My Lord! ହୋଣ୍ଡୁ ପୁରା noob... ଯା game uninstall କର୍, ତୋ ଠୁ ହବନି!",
        "Objection My Lord! Hondu pura noob... jaa game UNINSTALL kar, to thu habani!",
    ),
    "padhy_vs_pig": (
        "Order Order! ଘୁଷୁରୀ ଭାଇ, Sonu Da Poison ଆଗରେ ତୋ heavyweight reject! ପେଗ୍ ବନେଇଦେ ସାଙ୍ଗ!",
        "Order Order! Ghushuree bhai, Sonu Da Poison aagare to heavyweight REJECT! Peg baneide sanga!",
    ),
    "padhy_vs_chatta": (
        "ଆବେ ଚଟ୍ଟା! ତୋ ପାଟି ବନ୍ଦ କରିବାକୁ ଗୋଟେ legal notice... ଆଉ ଗୋଟେ ଗୋଇଠା ହିଁ କାଫି!",
        "Abe Chatta! To pati band karibaku gote legal notice... au gote goitha hin kaafi!",
    ),
    "padhy_vs_pullock": (
        "ହା ହା ପୁଲକ୍! ତୋ MBA case study court ରେ ବି fail, ଆଉ ମୋ ଆଗରେ ବି fail! next date ମାଗ୍!",
        "Ha ha Pullock! To MBA case study court re bi fail, au mo aagare bi fail! Next date maag!",
    ),

    # 5. PULLOCK — Ultra-Chill Sleepy MBA Zen
    "pullock_vs_hondu": (
        "ଆରେ ହୋଣ୍ଡୁ... ଏତେ hype କାହିଁକି? ତୋ fight ର ROI ପୁରା negative ରେ ଭାଇ...",
        "Aare Hondu... ete hype kahinki? To fight ra ROI pura NEGATIVE re bhai...",
    ),
    "pullock_vs_pig": (
        "ଧୀରେ ଘୁଷୁରୀ... ଏତେ ରାଗ ଭଲ ନୁହେଁ... ମୁଁ ତ ଆଖି ଅଧା ବନ୍ଦ କରି ତୋତେ ହରେଇ ଦେଲି...",
        "Dhire Ghushuree... ete raga bhala nuhen... mu ta aakhi adha band kari tote harei deli...",
    ),
    "pullock_vs_chatta": (
        "ଭାଇ ଚଟ୍ଟା... ଟିକେ mute ହ ନା... ତୋ ହାଲ୍ଲାରେ ମୋ ପୁରା vibe ଖରାପ ହେଇଗଲା...",
        "Bhai Chatta... tike MUTE ha na... to hallare mo pura vibe kharap heigala...",
    ),
    "pullock_vs_padhy": (
        "ଆରେ ପାଢ଼ୀ... ଏତେ toxic ହେଲେ BP ବଢ଼ିଯିବ... ଯା, ଥଣ୍ଡା ପାଣି ପିଇ chill କର୍...",
        "Aare Padhy... ete toxic hele BP badhijiba... jaa, thanda pani pii chill kar...",
    ),
}

# Save subtitle map so the game can import exact matching subtitles automatically
(OUT_DIR / "subtitles.json").write_text(
    json.dumps({k: v[1] for k, v in ROASTS.items()}, ensure_ascii=False, indent=2),
    encoding="utf-8",
)

targets = sys.argv[1:] if len(sys.argv) > 1 else list(ROASTS.keys())

for key in targets:
    winner = key.split("_vs_")[0]
    voice = VOICES[winner]
    text, _ = ROASTS[key]

    resp = client.text_to_speech.convert(
        text=text,
        language_code="od-IN",
        model="bulbul:v3",
        speaker=voice["speaker"],
        pace=voice["pace"],
        temperature=voice["temperature"],
        output_audio_codec="mp3",
        speech_sample_rate=24000,
    )
    out_path = OUT_DIR / f"{key}.mp3"
    out_path.write_bytes(base64.b64decode(resp.audios[0]))
    print(f"Saved {out_path} ({out_path.stat().st_size} bytes)")