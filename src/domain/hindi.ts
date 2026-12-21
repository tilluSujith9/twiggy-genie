// Hindi (Devanagari) to the Hinglish the rest of the app understands. Speech recognition in hi-IN
// writes Devanagari, so search, the demo Genie and the code-level "yes" gate read it through this.
// Longer phrases first, so "पाव भाजी" wins over "पाव".
const WORDS: [string, string][] = [
  ["गुलाब जामुन", "gulab jamun"], ["पाव भाजी", "pav bhaji"], ["वड़ा पाव", "vada pav"], ["वडा पाव", "vada pav"], ["पानी पूरी", "pani puri"],
  ["छोले भटूरे", "chole bhature"], ["दाल मखनी", "dal makhani"], ["बटर चिकन", "butter chicken"], ["जीरा राइस", "jeera rice"],
  ["पहला वाला", "the first one"], ["दूसरा वाला", "the second one"], ["तीसरा वाला", "the third one"], ["पहला", "first"], ["दूसरा", "second"], ["तीसरा", "third"],
  ["ऑर्डर कर दो", "place it"], ["ऑर्डर करो", "place it"], ["कर दो", "kar do"], ["कर दीजिए", "kar do"], ["ठीक है", "theek hai"],
  ["एक और", "ek aur"], ["कम तीखा", "kam teekha"],
  ["बिरयानी", "biryani"], ["बिरियानी", "biryani"], ["डोसा", "dosa"], ["दोसा", "dosa"], ["इडली", "idli"], ["वड़ा", "vada"], ["वडा", "vada"],
  ["उपमा", "upma"], ["पनीर", "paneer"], ["चिकन", "chicken"], ["मटन", "mutton"], ["मछली", "fish"], ["झींगा", "prawn"], ["अंडा", "egg"],
  ["थाली", "thali"], ["नूडल्स", "noodles"], ["चावल", "rice"], ["दाल", "dal"], ["पराठा", "paratha"], ["रोल", "roll"], ["सलाद", "salad"],
  ["खिचड़ी", "khichdi"], ["रसमलाई", "rasmalai"], ["मिठाई", "mithai"], ["मीठा", "meetha"], ["चाट", "chaat"], ["भेल", "bhel"],
  ["मसाला", "masala"], ["तीखा", "teekha"], ["मसालेदार", "spicy"], ["सस्ता", "cheaper"], ["जल्दी", "faster"],
  ["हाँ", "haan"], ["हां", "haan"], ["जी", "ji"], ["नहीं", "nahi"], ["मत", "mat"], ["रुको", "ruko"],
  ["मुझे", "mujhe"], ["चाहिए", "chahiye"], ["कुछ", "kuch"], ["और", "aur"], ["भी", "bhi"], ["एक", "ek"], ["दो", "do"], ["तीन", "teen"],
];

/** Known Hindi words in Latin script; anything else is left as it was. */
export function fromHindi(text: string): string {
  if (!/[\u0900-\u097F]/.test(text)) return text;
  // "दो कर दो" / "3 कर दीजिए": make it N.
  const NUM: Record<string, string> = { "एक": "one", "दो": "two", "तीन": "three", "चार": "four", "पाँच": "five", "पांच": "five" };
  let out = text.replace(/(एक|दो|तीन|चार|पाँच|पांच|\d+)\s*कर\s*(दो|दीजिए|दें)/g, (_, n: string) => `make it ${NUM[n] ?? n}`);
  for (const [hi, en] of WORDS) out = out.split(hi).join(en);
  return out.replace(/।/g, ".");
}
