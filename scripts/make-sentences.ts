/**
 * Generates ~1,000 short, varied English sentences across 25 topics.
 *
 * Each topic has a few hand-written templates and word lists. A seeded
 * random generator fills the templates, so the output is the same every
 * time you run it. Duplicates are dropped.
 *
 * Run: npx tsx scripts/make-sentences.ts  → writes data/sentences.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';

type Topic = { name: string; templates: string[]; slots: Record<string, string[]> };

const topics: Topic[] = [
  {
    name: 'cats',
    templates: ['{cat} {catdo} {place}.', 'My {cat} refuses to {catrefuse}.', 'The {cat} stared at the {thing} for an hour.'],
    slots: {
      cat: ['cat', 'kitten', 'old tabby', 'black cat', 'fluffy Persian', 'ginger cat'],
      catdo: ['sleeps', 'naps all afternoon', 'hides', 'purrs loudly', 'curls up'],
      place: ['on the warm laptop', 'under the bed', 'in a cardboard box', 'on the windowsill', 'inside the laundry basket', 'on my keyboard'],
      catrefuse: ['eat the new food', 'leave the sunny spot', 'come when called', 'use the expensive bed', 'get off the sofa'],
      thing: ['wall', 'goldfish bowl', 'red laser dot', 'ceiling fan', 'closed door'],
    },
  },
  {
    name: 'dogs',
    templates: ['The {dog} {dogdo} at the park.', 'Our {dog} loves {dogloves}.', 'A {dog} waited by the door for its owner.'],
    slots: {
      dog: ['puppy', 'golden retriever', 'tiny terrier', 'sleepy beagle', 'big shaggy dog', 'border collie'],
      dogdo: ['chased a ball', 'made new friends', 'rolled in the mud', 'barked at pigeons', 'ran in circles', 'dug a hole'],
      dogloves: ['long walks', 'squeaky toys', 'belly rubs', 'swimming in the lake', 'peanut butter treats', 'car rides'],
    },
  },
  {
    name: 'cooking',
    templates: ['{chef} {cook} {dish} for dinner.', 'Add a pinch of {spice} to the {dish2}.', 'The recipe for {dish} needs {ingredient}.'],
    slots: {
      chef: ['Grandma', 'My brother', 'The chef', 'We', 'Dad', 'My roommate'],
      cook: ['baked', 'grilled', 'cooked', 'made', 'fried', 'slow-roasted'],
      dish: ['lasagna', 'vegetable curry', 'fresh bread', 'pancakes', 'mushroom risotto', 'tacos', 'chicken soup'],
      dish2: ['soup', 'sauce', 'stew', 'salad dressing', 'scrambled eggs'],
      spice: ['salt', 'cumin', 'smoked paprika', 'black pepper', 'cinnamon', 'chili flakes'],
      ingredient: ['three eggs', 'fresh basil', 'a cup of rice', 'ripe tomatoes', 'butter and garlic', 'coconut milk'],
    },
  },
  {
    name: 'coffee & tea',
    templates: ['I need {drink} to start my morning.', 'This café serves the best {drink} in town.', '{drinker} spilled {drink} {spill}.'],
    slots: {
      drinker: ['She', 'My boss', 'The barista', 'I', 'A tourist'],
      spill: ['all over her notes', 'on the keyboard', 'on the train', 'on a white shirt'],
      drink: ['strong coffee', 'a hot espresso', 'green tea', 'an iced latte', 'chai', 'a cappuccino', 'herbal tea', 'cold brew', 'matcha'],
    },
  },
  {
    name: 'space',
    templates: ['{spaceobj} {spacedo}.', 'Astronomers discovered {spacefind}.', 'The {craft} sent back photos of {spaceobj2}.'],
    slots: {
      spaceobj: ['The moon', 'Mars', 'Jupiter', 'A distant galaxy', 'The sun', 'Saturn'],
      spacedo: ['looks huge tonight', 'has massive storms', 'is slowly moving away', 'glows red in the sky', 'is surrounded by icy rings', 'hides a frozen ocean'],
      spacefind: ['a new exoplanet', 'a black hole devouring a star', 'water on an asteroid', 'a rare comet', 'a galaxy with no dark matter'],
      craft: ['rover', 'space telescope', 'probe', 'satellite', 'lunar lander'],
      spaceobj2: ['dusty red craters', 'ancient riverbeds', 'swirling clouds', 'a frozen moon', 'colorful nebulae'],
    },
  },
  {
    name: 'weather',
    templates: ['{weather} {wtime}.', 'Bring {gear}, the forecast says {forecast}.', 'The {storm} knocked out power across the city.'],
    slots: {
      weather: ['It rained heavily', 'Snow fell quietly', 'The wind howled', 'Thick fog rolled in', 'The sun finally came out', 'Hail hammered the roof'],
      wtime: ['all night', 'this morning', 'during the wedding', 'on our day off', 'right after lunch'],
      gear: ['an umbrella', 'a warm coat', 'sunscreen', 'boots', 'a scarf'],
      forecast: ['showers', 'a heatwave', 'freezing temperatures', 'thunderstorms', 'strong winds'],
      storm: ['thunderstorm', 'blizzard', 'hurricane', 'ice storm', 'windstorm'],
    },
  },
  {
    name: 'football & sports',
    templates: ['{team} {sportdo} in the final minute.', 'The {athlete} {athletedo}.', 'Fans cheered as the {sportthing}.'],
    slots: {
      team: ['The home team', 'Our school team', 'The underdogs', 'The visiting side', 'The champions'],
      sportdo: ['scored the winning goal', 'lost on penalties', 'missed an easy shot', 'made a stunning comeback', 'equalized'],
      athlete: ['sprinter', 'goalkeeper', 'tennis player', 'swimmer', 'marathon runner', 'basketball player'],
      athletedo: ['broke the world record', 'twisted an ankle', 'trained for six hours', 'won a gold medal', 'retired after twenty years'],
      sportthing: ['ball hit the crossbar', 'runner crossed the finish line', 'referee blew the whistle', 'team lifted the trophy'],
    },
  },
  {
    name: 'programming',
    templates: ['{dev} {codedo}.', 'The {bug} took {duration} to fix.', 'Remember to {codetip} before you deploy.'],
    slots: {
      dev: ['The developer', 'My teammate', 'The junior engineer', 'I', 'Our team'],
      codedo: ['rewrote the parser in Rust', 'fixed a memory leak', 'added unit tests', 'refactored the login code', 'broke the build again', 'reviewed the pull request'],
      bug: ['off-by-one error', 'race condition', 'null pointer bug', 'caching issue', 'timezone bug'],
      duration: ['three days', 'all weekend', 'five minutes', 'a whole sprint', 'two hours'],
      codetip: ['run the tests', 'update the dependencies', 'check the logs', 'back up the database', 'write a changelog'],
    },
  },
  {
    name: 'machine learning',
    templates: ['The {model} {mldo}.', 'We trained {model2} on {mldata}.', 'Embeddings turn {embthing} into numbers.'],
    slots: {
      model: ['neural network', 'language model', 'image classifier', 'recommendation system', 'chatbot'],
      mldo: ['overfit the training data', 'learned to recognize faces', 'needs more GPUs', 'made a funny mistake', 'answered the question correctly'],
      model2: ['a small model', 'a transformer', 'the classifier', 'a decision tree'],
      mldata: ['millions of photos', 'movie reviews', 'medical scans', 'customer emails', 'song lyrics'],
      embthing: ['words', 'sentences', 'images', 'songs', 'products'],
    },
  },
  {
    name: 'travel',
    templates: ['We {traveldo} in {city}.', 'Our flight to {city} was {flight}.', 'Pack light if you are {trip}.'],
    slots: {
      traveldo: ['got lost', 'ate street food', 'rented bikes', 'watched the sunset', 'missed the last train', 'visited old temples'],
      city: ['Tokyo', 'Lisbon', 'Mexico City', 'Cairo', 'Reykjavik', 'Mumbai', 'Buenos Aires', 'Rome'],
      flight: ['delayed by six hours', 'surprisingly smooth', 'overbooked', 'cancelled', 'full of crying babies'],
      trip: ['backpacking through Asia', 'hiking for a week', 'traveling by train', 'going on a road trip'],
    },
  },
  {
    name: 'music',
    templates: ['{musician} {musicdo}.', 'This {genre} song is stuck in my head.', 'I am learning to play the {instrument}.'],
    slots: {
      musician: ['The band', 'The singer', 'A street violinist', 'The orchestra', 'My neighbor'],
      musicdo: ['played a sold-out show', 'released a new album', 'practiced the same chord all night', 'cancelled the tour', 'sang an old folk song'],
      genre: ['jazz', 'pop', 'heavy metal', 'reggae', 'classical', 'hip hop', 'country'],
      instrument: ['guitar', 'piano', 'drums', 'cello', 'ukulele', 'trumpet'],
    },
  },
  {
    name: 'health',
    templates: ['The doctor said I should {healthtip}.', '{patient} woke up with {symptom}.', '{exercise} {exgood}.'],
    slots: {
      patient: ['I', 'My son', 'Grandpa', 'She', 'The whole family'],
      exgood: ['is good for your heart', 'helps you sleep better', 'clears my head', 'is easy on the joints'],
      healthtip: ['drink more water', 'sleep eight hours', 'eat more vegetables', 'walk every day', 'reduce sugar', 'rest my knee'],
      symptom: ['a headache', 'a sore throat', 'a fever', 'a stiff neck', 'a runny nose', 'back pain'],
      exercise: ['Swimming', 'Cycling', 'Brisk walking', 'Dancing', 'Jogging', 'Rowing'],
    },
  },
  {
    name: 'money',
    templates: ['{moneywho} {moneydo}.', 'Prices of {good} went up again.', 'I am saving up for {goal}.'],
    slots: {
      moneywho: ['The bank', 'My landlord', 'The company', 'Our family', 'The government'],
      moneydo: ['raised interest rates', 'increased the rent', 'cut its budget', 'paid off the loan', 'announced tax changes'],
      good: ['groceries', 'gasoline', 'concert tickets', 'houses', 'electricity', 'coffee beans'],
      goal: ['a new laptop', 'a trip to Japan', 'a used car', 'my wedding', 'retirement'],
    },
  },
  {
    name: 'school',
    templates: ['The {teacher} {teachdo}.', 'I have a {subject} exam {examtime}.', 'Students {studentdo}.'],
    slots: {
      teacher: ['teacher', 'professor', 'tutor', 'principal', 'substitute teacher'],
      teachdo: ['gave us extra homework', 'explained fractions with pizza', 'cancelled class', 'graded the essays', 'told a terrible joke'],
      subject: ['math', 'history', 'chemistry', 'biology', 'French', 'physics'],
      examtime: ['tomorrow', 'next week', 'on Monday', 'in an hour'],
      studentdo: ['studied in the library until midnight', 'formed a study group', 'forgot their homework', 'presented their science project'],
    },
  },
  {
    name: 'nature',
    templates: ['{nature} {naturedo}.', 'We hiked to {spot}.', 'A {bird} built a nest in the {tree}.'],
    slots: {
      nature: ['The forest', 'The river', 'The old oak tree', 'The meadow', 'The waterfall', 'The desert'],
      naturedo: ['turns gold in autumn', 'flooded after the storm', 'is full of wildflowers', 'echoes with birdsong', 'freezes every winter'],
      spot: ['a hidden lake', 'the top of the mountain', 'a quiet valley', 'an old lighthouse', 'a canyon viewpoint'],
      bird: ['robin', 'pair of swallows', 'crow', 'woodpecker', 'owl'],
      tree: ['apple tree', 'pine tree', 'old chimney', 'hedge', 'garden shed'],
    },
  },
  {
    name: 'ocean',
    templates: ['{sea} {seado}.', 'Divers found {seafind} near the reef.', 'The waves were {waves} today.'],
    slots: {
      sea: ['A whale', 'A pod of dolphins', 'The octopus', 'A sea turtle', 'A shark', 'The jellyfish'],
      seado: ['swam beside our boat', 'disappeared into the deep', 'changed color to hide', 'came up to breathe', 'drifted with the current'],
      seafind: ['a sunken ship', 'rare coral', 'an old anchor', 'a family of seahorses', 'plastic waste'],
      waves: ['huge', 'calm', 'perfect for surfing', 'too rough to swim', 'gentle'],
    },
  },
  {
    name: 'movies & books',
    templates: ['The {media} was {opinion}.', 'I cried at the end of {story}.', 'She is reading a {bookgenre} novel.'],
    slots: {
      media: ['movie', 'sequel', 'documentary', 'TV series', 'novel', 'comic book'],
      opinion: ['way too long', 'better than the original', 'boring', 'absolutely hilarious', 'beautifully shot', 'confusing'],
      story: ['that old film', 'the last episode', 'the book', 'the animated movie'],
      bookgenre: ['mystery', 'fantasy', 'science fiction', 'romance', 'horror', 'historical'],
    },
  },
  {
    name: 'cars & transport',
    templates: ['{vehicle} {vehicledo}.', 'Traffic was {traffic} this morning.', 'I take the {transit} to work.'],
    slots: {
      vehicle: ['My old car', 'The bus', 'The electric scooter', 'The train', 'The taxi', 'My bicycle'],
      vehicledo: ['broke down on the highway', 'got a flat tire', 'was twenty minutes late', 'ran out of battery', 'needs new brakes'],
      traffic: ['terrible', 'surprisingly light', 'stuck for an hour', 'backed up for miles'],
      transit: ['subway', 'ferry', 'tram', 'bus', 'bike'],
    },
  },
  {
    name: 'feelings',
    templates: ['I feel {feeling} {feelwhy}.', 'He was {feeling} after the news.', 'It is okay to feel {feeling} sometimes.'],
    slots: {
      feeling: ['anxious', 'really happy', 'lonely', 'excited', 'exhausted', 'grateful', 'nervous', 'proud', 'frustrated'],
      feelwhy: ['about the interview', 'today', 'when it rains', 'before big decisions', 'about moving away'],
    },
  },
  {
    name: 'home & chores',
    templates: ['I need to {chore} this weekend.', 'The {appliance} {broke}.', 'Our {room} is {roomstate}.'],
    slots: {
      chore: ['clean the kitchen', 'do the laundry', 'mow the lawn', 'fix the leaky tap', 'paint the bedroom', 'vacuum the stairs'],
      appliance: ['washing machine', 'fridge', 'dishwasher', 'heater', 'toaster', 'microwave'],
      broke: ['stopped working', 'is making strange noises', 'leaked everywhere', 'keeps beeping'],
      room: ['living room', 'kitchen', 'garage', 'attic', 'bathroom'],
      roomstate: ['a total mess', 'freshly painted', 'too small', 'full of boxes', 'always cold'],
    },
  },
  {
    name: 'work',
    templates: ['{boss} {bossdo}.', 'I have {meetings} today.', 'She got {jobnews}.'],
    slots: {
      boss: ['My manager', 'The CEO', 'Our client', 'The new hire', 'HR'],
      bossdo: ['moved the deadline up', 'scheduled another meeting', 'approved the budget', 'praised the team', 'sent a long email'],
      meetings: ['back-to-back meetings', 'a performance review', 'a job interview', 'a presentation', 'no meetings at all'],
      jobnews: ['promoted', 'a new job offer', 'laid off', 'a raise', 'her first internship'],
    },
  },
  {
    name: 'gardening & plants',
    templates: ['My {plant} {plantdo}.', 'Water the {plant2} {freq}.', 'We planted {seed} in the spring.'],
    slots: {
      plant: ['tomato plants', 'cactus', 'roses', 'basil', 'houseplant', 'sunflowers'],
      plantdo: ['finally bloomed', 'is dying', 'grew taller than me', 'got eaten by snails', 'needs more sunlight'],
      plant2: ['ferns', 'orchid', 'succulents', 'herbs', 'lawn'],
      freq: ['once a week', 'every morning', 'only when the soil is dry', 'twice a day in summer'],
      seed: ['carrot seeds', 'potatoes', 'tulip bulbs', 'pumpkins', 'strawberries'],
    },
  },
  {
    name: 'history',
    templates: ['The {empire} {histdo}.', 'Archaeologists uncovered {artifact}.', 'In {era}, people {pastdo}.'],
    slots: {
      empire: ['Roman Empire', 'ancient Egyptians', 'Mongol army', 'Vikings', 'Inca civilization'],
      histdo: ['built roads across Europe', 'sailed to distant lands', 'collapsed after centuries', 'built huge pyramids', 'traded across the mountains'],
      artifact: ['a buried city', 'ancient coins', 'a royal tomb', 'clay tablets', 'a bronze sword'],
      era: ['the Middle Ages', 'the Stone Age', 'the 1800s', 'ancient Greece'],
      pastdo: ['traveled by horse', 'wrote letters by candlelight', 'hunted mammoths', 'believed the earth was flat'],
    },
  },
  {
    name: 'phones & gadgets',
    templates: ['My {gadget} {gadgetdo}.', 'The new {gadget2} has {feature}.', 'Turn off {notif} before bed.'],
    slots: {
      gadget: ['phone', 'laptop', 'smartwatch', 'headphones', 'tablet', 'game console'],
      gadgetdo: ['died at the worst moment', 'fell in the sink', 'keeps restarting', 'is too slow now', 'has a cracked screen'],
      gadget2: ['phone', 'camera', 'smart speaker', 'e-reader', 'drone'],
      feature: ['an amazing camera', 'a foldable screen', 'week-long battery life', 'voice control'],
      notif: ['notifications', 'your phone', 'the TV', 'all screens'],
    },
  },
  {
    name: 'shopping',
    templates: ['{shopper} bought {item} {shopwhere}.', 'The {store} has a sale on {item}.', 'I returned the {returned} because it {why}.'],
    slots: {
      shopper: ['I', 'My sister', 'We', 'A customer', 'Mom'],
      item: ['winter jackets', 'running shoes', 'a new sofa', 'fresh fruit', 'used books', 'a lamp'],
      shopwhere: ['online', 'at the market', 'at the mall', 'on sale', 'from a thrift store'],
      store: ['supermarket', 'bookstore', 'shoe shop', 'hardware store', 'bakery'],
      returned: ['jacket', 'blender', 'shoes', 'phone case', 'dress'],
      why: ['was too small', 'arrived broken', 'was the wrong color', 'stopped working'],
    },
  },
  {
    name: 'celebrations',
    templates: ['We celebrated {occasion} with {celebrate}.', 'The {party} lasted until {late}.', 'Happy {greeting} to everyone!'],
    slots: {
      occasion: ['her birthday', 'the new year', 'our anniversary', 'graduation', 'Diwali', 'the holidays'],
      celebrate: ['a huge cake', 'fireworks', 'a family dinner', 'karaoke', 'a picnic', 'dancing'],
      party: ['wedding party', 'street festival', 'office party', 'surprise party'],
      late: ['midnight', 'sunrise', '3 am', 'the neighbors complained'],
      greeting: ['birthday', 'new year', 'holidays', 'anniversary'],
    },
  },
];

/** Tiny seeded random number generator (mulberry32) so output is repeatable. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = rng(42);
const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
const PER_TOPIC = 40;

const out: { text: string; topic: string }[] = [];
for (const t of topics) {
  const seen = new Set<string>();
  let tries = 0;
  while (seen.size < PER_TOPIC && tries++ < 5000) {
    const tpl = pick(t.templates);
    const raw = tpl.replace(/\{(\w+)\}/g, (_, k) => pick(t.slots[k]));
    const text = raw[0].toUpperCase() + raw.slice(1);
    if (!seen.has(text)) {
      seen.add(text);
      out.push({ text, topic: t.name });
    }
  }
}

mkdirSync('data', { recursive: true });
writeFileSync('data/sentences.json', JSON.stringify(out, null, 0));
console.log(`Wrote ${out.length} sentences across ${topics.length} topics.`);
