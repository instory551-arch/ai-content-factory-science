import type { Config } from "./config";
import { normalizeStory } from "./schema";
import type { Story } from "../../src/types";

// Built-in sample story used by `--mock` runs (no API calls). Goes through the same validation as real Gemini output.
const L: Array<[string, string, any]> = [
  ["क्या चाय की कीमत आपको बेवकूफ बना रही है?", "Kya chai ki keemat aapko bewakoof bana rahi hai?", { bg: "grad_navy", cam: "push_face", tr: "fade", tint: "warm", tag: "curious", ch: [["A", "center", "shocked", "point", true]], pr: [["question", 3, "center"]], sfx: [["sting", 0]] }],
  ["रमेश की चाय की दुकान पर दो बोर्ड लगे थे", "Ramesh ki chai ki dukaan par do board lage the", { bg: "street", cam: "pan_right", tr: "slide_left", tint: "none", ch: [["A", "left", "happy", "wave", true], ["B", "right", "thinking", "idle", false]], pr: [["clock", 7, "center"]] }],
  ["छोटी चाय दस रुपये और बड़ी चाय पंद्रह रुपये", "Chhoti chai das rupaye aur badi chai pandrah rupaye", { bg: "market", cam: "zoom_in", tr: "wipe", tint: "golden", ch: [["A", "left", "happy", "point", true], ["B", "right", "happy", "idle", false]], pr: [["money", 3, "center"]] }],
  ["सब लोग सस्ती वाली छोटी चाय ही लेते थे", "Sab log sasti wali chhoti chai hi lete the", { bg: "market", cam: "pan_left", tr: "slide_right", tint: "none", ch: [["B", "center", "smug", "shrug", true]], pr: [["pizza", 4, "left"]] }],
  ["फिर रमेश के बेटे ने कहा, पापा, एक नया कप निकालो", "Phir Ramesh ke bete ne kaha, papa, ek naya cup nikalo", { bg: "kitchen", cam: "zoom_out", tr: "iris", tint: "warm", tag: "mischievously", ch: [["A", "left", "excited", "jump", true], ["B", "right", "confused", "idle", false]], pr: [["bulb", 6, "center"]], sfx: [["ding", 6]] }],
  ["उसने बीस रुपये वाली जंबो चाय का बोर्ड लगा दिया", "Usne bees rupaye wali jumbo chai ka board laga diya", { bg: "street", cam: "tilt", tr: "whip", tint: "none", ch: [["A", "center", "smug", "point", true]], pr: [["trophy", 4, "left"]], sfx: [["boing", 5]] }],
  ["अब कोई जंबो नहीं खरीदता था, लेकिन सब बड़ी चाय लेने लगे", "Ab koi jumbo nahin kharidta tha, lekin sab badi chai lene lage", { bg: "market", cam: "shake", tr: "zoom", tint: "cool", ch: [["B", "left", "confused", "shrug", true], ["A", "right", "laughing", "idle", false]], pr: [["exclaim", 6, "center"]] }],
  ["क्योंकि जंबो के सामने बड़ी चाय सस्ती लगने लगी", "Kyunki jumbo ke saamne badi chai sasti lagne lagi", { bg: "grad_purple", cam: "push_face", tr: "flash", tint: "cool", tag: "serious", ch: [["A", "center", "thinking", "idle", true]], pr: [["brain", 5, "right"]] }],
  ["इसे डिकॉय प्राइसिंग कहते हैं, और रमेश की कमाई दोगुनी हो गई", "Ise decoy pricing kehte hain, aur Ramesh ki kamai dugni ho gayi", { bg: "market", cam: "zoom_in", tr: "slide_left", tint: "golden", tag: "excited", ch: [["A", "left", "excited", "celebrate", true], ["B", "right", "happy", "celebrate", false]], pr: [["money", 9, "center"], ["star", 11, "left"]], sfx: [["sparkle", 9]] }],
  ["अगली बार बोर्ड देखकर सोचना, असली खेल क्या है?", "Agli baar board dekhkar sochna, asli khel kya hai?", { bg: "night_city", cam: "zoom_out", tr: "iris", tint: "dark", tag: "whispers", ch: [["A", "center", "smug", "wave", true]], pr: [["magnifier", 5, "right"]], sfx: [["tick", 7]] }],
];

export function mockStory(cfg: Config): Story {
  const raw = {
    title: "Chai Wale Ka Dimaag",
    youtube_title: "Chai wale ne kaise doguni kamai ki?",
    hook_text: "CHAI KA TRICK!", hook_small: "BOARD DEKHO", badge_text: "DECOY PRICING",
    description: "Ek chai wale ki chhoti si kahani jo aapko dukaan ke boards ko dekhne ka nazariya badal degi.",
    hashtags: ["#Shorts", "#Hindi", "#BusinessSecrets", "#Psychology", "#ChaiWala", "#Reels"],
    topic_key: "mock-decoy-pricing-chai", topic_summary: "Decoy pricing explained through a chai stall", category: "business_secrets",
    fact_note: "Decoy pricing is a well-documented pricing effect.", cta_text: "Follow karo!", music_mood: "funny",
    characters: [
      { id: "A", name: "Ramesh", skin: "#c98f63", hair: "#241812", hair_style: "short", shirt: "#f4a43a", pants: "#2f3a63", outfit: "shirt", accessory: "mustache", voice: "male" },
      { id: "B", name: "Chintu", skin: "#d9a577", hair: "#1d1410", hair_style: "spiky", shirt: "#4aa3ff", pants: "#444a6a", outfit: "hoodie", accessory: "none", voice: "child" },
    ],
    scenes: L.map(([hi, rom, o]) => ({
      bg: o.bg, tint: o.tint, camera: o.cam, transition: o.tr, speaker: "narrator", tag: o.tag ?? "",
      words: hi.split(" ").map((h: string, i: number) => ({ hi: h, rom: rom.split(" ")[i] })),
      characters: o.ch.map(([id, slot, emotion, action, speaking]: any[]) => ({ id, slot, emotion, action, speaking })),
      props: (o.pr ?? []).map(([icon, word_index, slot]: any[]) => ({ icon, word_index, slot })),
      sfx: (o.sfx ?? []).map(([name, word_index]: any[]) => ({ name, word_index })),
    })),
  };
  return normalizeStory(raw, cfg);
}
