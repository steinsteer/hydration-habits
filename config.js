/* =====================================================================
   THIS IS THE ONLY FILE YOU NEED TO EDIT TO CHANGE THE SURVEY.

   Rules that keep it working:
   - Keep the "quotes" around text and the comma at the end of each line.
   - Every "id" becomes a column name in your Google Sheet. Use small
     letters, numbers and _ only. Don't change an id once you have answers.
   - After editing, open the site and look at the first screen. If something
     here is wrong, a yellow "Setup" box tells you what to fix.
   ===================================================================== */

window.SURVEY_CONFIG = {

  /* 1. CONNECTION ---------------------------------------------------- */

  // Paste your Apps Script web app address here. It ends in /exec
  scriptUrl: "https://script.google.com/macros/s/AKfycbwR4Pgmv-h4YkTkd6O1ry02pjp-XwwqmCAMpKXcQfMVrnJZzA9mK9IkneR9fAbdvGY/exec",

  // Google and Microsoft addresses that are always accepted.
  emailDomains: [
    "gmail.com", "googlemail.com",
    "outlook.com", "hotmail.com", "live.com", "msn.com"
  ],

  // Extra domains, for school accounts. Example: ["myschool.edu.ec"]
  extraEmailDomains: ["menoruio.edu.ec"],


  /* LOOK --------------------------------------------------------------- */

  // "color" = red, gold and turquoise logo.   "blue" = all-blue logo.
  // To compare them, open the site with ?look=color or ?look=blue at the end of the link.
  look: "color",


  /* 2. MAIN MENU AND FIRST SCREENS ------------------------------------- */
  /*
     menuTitle, menuText = the button on the main menu
     title, purpose, duration = the first screen after choosing it
     Don't write the brand name inside "survey", so its answers stay unbiased.
  */

  menuQuestion: "What would you like to do?",

  paths: {
    survey: {
      menuTitle: "Survey",
      menuText: "Tell us how you train and what you drink. About 3 minutes.",
      title: "Hydration habits in sports",
      purpose: "Tell us what you really drink when you train, for a student business research project.",
      duration: "About 3 minutes"
    },
    test: {
      menuTitle: "Product test",
      menuText: "See our drink and tell us what you'd pick. About 1 minute.",
      title: "Would you pick our drink?",
      purpose: "Look at four products and tell us what you would really take, for a student business research project.",
      duration: "About 1 minute"
    },
    interview: {
      menuTitle: "Book an interview",
      menuText: "Choose a time to talk with our team.",
      title: "Talk with our team",
      purpose: "Tell us in person how you train and what you drink, for a student business research project.",
      duration: "Pick the time that suits you",
      // Replaces the "Your name and email" privacy text below, because here you need them.
      nameAndEmail: "Used to arrange your interview and avoid double bookings. Never shared or published."
    }
  },

  privacy: [
    ["Who is asking", "A student team in AP Business with Personal Finance at Colegio Menor, Ecuador. This is a school project."],
    ["What we collect", "Your name, email and answers, plus the link you came from, whether you're on a phone or a computer, and a random response number."],
    ["Your name and email", "Only used to avoid duplicate answers. Never shared or published."],
    ["The results", "Reported only as totals, never person by person."]
  ],

  consent: "I understand how my information will be used, and I agree to take part.",


  /* 3. SURVEY QUESTIONS ------------------------------------------------ */
  /*
     type: "single"  = choose one
           "multi"   = choose one or more
           "text"    = short written answer

     withPrevious: true   shows the question on the same screen as the one above
     exclusive: "None"    (multi only) choosing this clears the other choices
     skipIf: {...}        hides the question after a certain earlier answer,
                          and saves "Not asked" in the Sheet
  */

  questions: [
    {
      id: "age", type: "single",
      text: "How old are you?",
      options: ["Under 13", "13–14", "15–17", "18–24", "25+"]
    },
    {
      id: "colegio_menor", type: "single", withPrevious: true,
      text: "Are you a student at Colegio Menor?",
      options: ["Yes", "No"]
    },
    {
      id: "main_sport", type: "text",
      text: "What is your main sport or physical activity?",
      placeholder: "For example: football"
    },
    {
      id: "training_days", type: "single", withPrevious: true,
      text: "In the past 7 days, on how many days did you train for 30 minutes or more?",
      options: ["0", "1–2", "3–4", "5+"]
    },
    {
      id: "last_drink", type: "single",
      text: "What did you mainly drink at your last training session?",
      options: ["Water", "Sports drink", "Electrolyte powder or tablets", "Other", "Nothing"]
    },
    {
      id: "drink_reason", type: "single",
      text: "What was the main reason you had that drink?",
      options: ["Habit", "It was available", "Taste", "Price", "Less sugar", "Coach or teammates", "Other"],
      skipIf: { question: "last_drink", answer: "Nothing" }
    },
    {
      id: "drink_place", type: "single",
      text: "Where did you get it?",
      options: ["Home", "Cafeteria", "Tienda", "Supermarket", "Gym", "Other"],
      skipIf: { question: "last_drink", answer: "Nothing" }
    },
    {
      id: "price_paid", type: "single",
      text: "How much did you pay for the last sports drink you bought?",
      options: ["Under $0.75", "$0.75–$1.00", "$1.01–$1.25", "$1.26–$1.50", "Over $1.50", "I don't remember", "I've never bought one"]
    },
    {
      id: "checked_sugar", type: "single",
      text: "The last time you bought a drink, did you check its sugar content?",
      options: ["No", "Yes, and I bought it", "Yes, and I chose another"]
    },
    {
      id: "bottle_problems", type: "multi",
      text: "In the past month, which problems have you had with a bottle?",
      options: ["Leaked", "Didn't fit in my bag", "Too small", "Too big", "Hard to open", "Got warm", "None"],
      exclusive: "None"
    },
    {
      id: "heard_from", type: "single",
      text: "Where did you first hear about the last new drink or snack you tried?",
      options: ["Instagram", "TikTok", "WhatsApp", "Friend or teammate", "Coach", "Saw it in a store", "Other"]
    },
    {
      id: "top_app", type: "single",
      text: "Which app did you spend the most time on yesterday?",
      options: ["Instagram", "TikTok", "WhatsApp", "YouTube", "Other", "None"]
    }
  ],


  /* 4. BRAND REVEAL ---------------------------------------------------- */

  revealLine: "Now meet the drink we're building.",


  /* 5. PRODUCT TEST (A/B TEST) ----------------------------------------- */
  /*
     Each person sees only one version of each test, chosen at random.
     "product" is the same in both versions. Only "detail" (big gold text)
     or "image" should change between A and B.
  */

  abQuestion: "You just finished training and this is in front of you. What do you take?",
  abOptions: ["This drink", "My usual sports drink", "Water", "Nothing"],

  abTests: [
    {
      id: "price", product: "600 ml sports drink",
      A: { detail: "$1.00" },
      B: { detail: "$1.50" }
    },
    {
      id: "flavor", product: "600 ml sports drink",
      A: { detail: "Naranjilla" },
      B: { detail: "Orange" }
    },
    {
      id: "sugar", product: "600 ml sports drink",
      A: { detail: "Low in sugar" },
      B: { detail: "High in electrolytes" }
    },
    {
      id: "bottle", product: "600 ml sports drink",
      // A = blue squeeze bottle.   B = gold pouch.
      A: { image: "assets/bottle-a.jpg", alt: "Picture of the sports drink" },
      B: { image: "assets/bottle-b.jpg", alt: "Picture of the sports drink" }
    }
  ],


  /* 6. LAST QUESTION OF THE PRODUCT TEST ------------------------------- */

  commitment: {
    id: "tasting",
    text: "We're running a free tasting of Kraken at school. Want us to save you a sample?",
    options: ["Yes, save me one", "No thanks"],
    note: "If you say yes, we'll also use your name and email to save your sample."
  },


  /* 7. INTERVIEW TIMES -------------------------------------------------- */
  /*
     Write each free time in quotes, with a comma after it. For example:
       "Monday 11 January, 15:00",
       "Monday 11 January, 15:30",
     A time disappears from the site as soon as someone books it.
     Remove times that have passed.
  */

  interview: {
    text: "Which time works for you?",
    note: "",          // Optional. For example: "We'll meet in the library for 15 minutes."
    slots: [
      "Sunday 3 January, 15:00",
      "Sunday 3 January, 15:15",
      "Sunday 3 January, 15:30"
    ],
    noSlots: "There are no free times right now. Please check again soon.",
    thanksTitle: "Your interview is booked.",
    thanksText: "Take a screenshot so you don't forget. See you there!"
  },


  /* 8. THANK-YOU SCREEN ------------------------------------------------ */

  tagline: "The World Is Yours.",
  thanksTitle: "Your answers are saved.",
  thanksText: "Thank you for helping with our research."
};
