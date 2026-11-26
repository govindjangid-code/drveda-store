export type BlogSection =
  | { type: "paragraph"; text: string }
  | { type: "heading"; text: string }
  | { type: "list"; items: string[] };

export type BlogArticle = {
  slug: string;
  title: string;
  intro: string;
  image: string;
  sections: BlogSection[];
};

export const blogArticles: BlogArticle[] = [
  {
    slug: "how-to-get-natural-glowing-skin-at-home",
    title: "How to Get Natural Glowing Skin at Home?",
    intro: "Healthy, glowing skin is not only about using the right products. It begins with consistent daily habits, gentle care and a routine that supports your skin from within.",
    image: "https://drveda.in/cdn/shop/articles/Group_27_1.jpg?v=1794646988",
    sections: [
      { type: "heading", text: "Why Natural Glowing Skin Matters" },
      { type: "paragraph", text: "Your skin naturally renews itself, and good skincare can help protect, nourish and support that process. The goal is not to change your skin completely, but to keep it clean, hydrated and comfortable." },
      { type: "heading", text: "Start with a Simple Daily Routine" },
      { type: "list", items: [
        "Cleanse gently twice a day to remove dirt, sweat and excess oil.",
        "Use a mild exfoliant once or twice a week to remove dead skin cells.",
        "Apply a lightweight moisturiser while your skin is still slightly damp.",
        "Use sunscreen every day, even when staying indoors or on cloudy days.",
        "Remove makeup completely before going to sleep.",
      ] },
      { type: "heading", text: "Support Your Skin from the Inside" },
      { type: "paragraph", text: "An antioxidant-rich diet with fruits, vegetables, nuts and whole grains supports skin health. Drink enough water throughout the day, but remember that hydration works together with topical skincare and a balanced lifestyle." },
      { type: "heading", text: "Healthy Habits for a Natural Glow" },
      { type: "list", items: [
        "Aim for seven to eight hours of sleep.",
        "Manage stress through walking, breathing exercises or quiet time.",
        "Avoid frequently changing products or using too many actives together.",
        "Do not pick at acne or squeeze your skin.",
        "Clean phone screens, pillow covers and makeup tools regularly.",
      ] },
      { type: "heading", text: "Ingredients to Look For" },
      { type: "paragraph", text: "Vitamin C helps brighten dull-looking skin, niacinamide supports tone and barrier function, hyaluronic acid helps retain moisture, and gentle botanical extracts can help soothe the skin. Introduce one product at a time and patch test if you have sensitive skin." },
      { type: "heading", text: "Be Consistent, Not Aggressive" },
      { type: "paragraph", text: "Natural results take time. A simple routine used consistently is usually more helpful than frequent harsh treatments. If irritation, persistent acne or pigmentation continues, consult a dermatologist." },
    ],
  },
  {
    slug: "what-are-the-best-ways-to-reduce-stress-and-improve-focus",
    title: "What Are the Best Ways to Reduce Stress and Improve Focus?",
    intro: "Stress can affect sleep, mood and concentration. Small, repeatable habits can help calm the mind, improve energy and create a better environment for focus.",
    image: "https://drveda.in/cdn/shop/articles/Group_42.png?v=1794647045",
    sections: [
      { type: "heading", text: "Understand What Your Stress is Saying" },
      { type: "paragraph", text: "Stress is the body's response to demands or pressure. Short periods can help us respond, but ongoing stress may make it harder to rest, think clearly or complete everyday tasks." },
      { type: "heading", text: "Build a Calmer Daily Routine" },
      { type: "list", items: [
        "Begin the day with a few minutes without notifications.",
        "Break large tasks into small, clear steps.",
        "Try the Pomodoro method: 25 minutes of focused work followed by a short break.",
        "Keep regular sleep and meal timings.",
        "Spend time outside or move your body regularly.",
      ] },
      { type: "heading", text: "Use Breathing and Mindfulness" },
      { type: "paragraph", text: "Slow, relaxed breathing can signal the body to settle. Sit comfortably, breathe in gently for four counts and out for six counts. Repeat for one to five minutes, without forcing the breath." },
      { type: "heading", text: "Reduce Digital Overload" },
      { type: "list", items: [
        "Turn off unnecessary alerts.",
        "Keep social media for defined periods instead of checking throughout the day.",
        "Create a clean, uncluttered workspace.",
        "Avoid caffeine later in the day if it affects your sleep.",
      ] },
      { type: "heading", text: "Support Focus with Nutrition and Sleep" },
      { type: "paragraph", text: "Regular meals, adequate water and balanced nutrition support steady energy. Prioritise a consistent sleep schedule and limit bright screens before bed so your mind has time to wind down." },
      { type: "heading", text: "Move, Connect and Rest" },
      { type: "paragraph", text: "Walking, stretching and exercise can help release physical tension and improve mood. Talking with someone you trust, or taking a proper break, can also make challenges feel more manageable." },
      { type: "heading", text: "When to Seek Additional Help" },
      { type: "paragraph", text: "If stress feels overwhelming, continues for a long time or affects daily life, speaking with a qualified healthcare professional or counsellor is a positive step." },
    ],
  },
  {
    slug: "top-essential-oils-for-pain-relief-and-inflammation",
    title: "Top Essential Oils for Pain Relief and Inflammation",
    intro: "Certain essential oils may provide temporary comfort and relaxation when used correctly. They should be diluted, patch tested and used only as supportive care.",
    image: "https://drveda.in/cdn/shop/articles/Group_42_1.png?v=1794647130",
    sections: [
      { type: "heading", text: "Understanding Pain and Inflammation" },
      { type: "paragraph", text: "Inflammation is the body's natural response to injury or irritation. Mild muscle stiffness or temporary soreness may benefit from gentle massage, warmth or cool-down habits. Persistent pain should be assessed by a healthcare professional." },
      { type: "heading", text: "Essential Oils to Know" },
      { type: "list", items: [
        "Peppermint oil: often used for a cooling effect and relief from muscle discomfort.",
        "Lavender oil: commonly used to support relaxation and reduce feelings of tension.",
        "Eucalyptus oil: its fresh aroma may help with a feeling of clear breathing.",
        "Rosemary oil: traditionally used in massage for tired, overworked muscles.",
        "Chamomile oil: a gentle option often chosen for calming support.",
        "Frankincense oil: commonly included in soothing massage blends.",
      ] },
      { type: "heading", text: "How to Make a Simple Roll-On Blend" },
      { type: "paragraph", text: "Add a total of 5–8 drops of essential oils to 10 ml of carrier oil, such as coconut, jojoba or sweet almond oil. A gentle blend can include 3 drops of lavender and 2–3 drops of peppermint or eucalyptus. Never apply undiluted essential oils directly to skin." },
      { type: "heading", text: "How to Use Safely" },
      { type: "list", items: [
        "Patch test on a small area of skin before broader use.",
        "Use only on intact skin and avoid eyes, mouth and broken areas.",
        "Stop immediately if irritation, redness or discomfort develops.",
        "Do not ingest essential oils.",
        "Seek medical advice before use during pregnancy or with existing health conditions.",
      ] },
      { type: "heading", text: "A Gentle Massage Routine" },
      { type: "paragraph", text: "Apply the diluted blend to the outside of the area that feels sore, then massage slowly with light pressure. Combine massage with rest, hydration and gentle movement. Essential oils are supportive care and should not replace professional treatment for ongoing or severe pain." },
    ],
  },
];

export function getBlogArticle(slug: string) {
  return blogArticles.find((article) => article.slug === slug);
}
