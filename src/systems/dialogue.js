export const CHARACTER_VOICES = Object.freeze({
  Mama: Object.freeze({ personality:'territorial, protective, practical, affectionate without fuss', cadence:'short direct instructions; warm names for her cubs; dry observations about people', vocabulary:'little paws, cubs, grove, trails, home, hungry' }),
  Bramble: Object.freeze({ personality:'player-led, curious, learning by doing', cadence:'mostly expressed through actions rather than spoken lines', vocabulary:'nonverbal reactions' }),
  Clover: Object.freeze({ personality:'protective, attentive, apologetic when taking food', cadence:'quick check-ins and earnest observations', vocabulary:'look, stay close, I got it, sorry' }),
  Biscuit: Object.freeze({ personality:'opportunistic, competitive, food-motivated, eager for Mama’s approval', cadence:'confident claims and blunt little boasts', vocabulary:'mine, saw it first, Mama, next time' }),
  Visitors: Object.freeze({ personality:'ordinary people caught off guard by an unexpected bear encounter', cadence:'brief, specific, increasingly alarmed', vocabulary:'trail, campsite, ranger, camera, car' })
});

const LINES = Object.freeze({
  Mama: {
    huntWin: [
      'Good paws, Bramble. You brought your litter home.',
      'I saw the way you kept moving. That is how you learn.',
      'Come closer, little hunter. Let Mama look at you.',
      'You found your feet out there. Keep finding them.',
      'That was a proper hunt. Your paws are getting sure.',
      'You remembered the trail and brought your family back.'
    ],
    huntLoss: [
      'Not every hunt goes well. Come sit; we will try again.',
      'You came home. That matters. Stay close to Clover next time.',
      'You looked tired out there. Eat first, then listen.',
      'The park is still here tomorrow. So are your paws.'
    ],
    huntRare: [
      'A strange visitor, and you came home with a trophy. Hm. Not bad.',
      'That one brought a great deal of noise. You handled it.',
      'Show me what you found. Then come rest.'
    ],
    cuddle: [
      'Come under my chin, Bramble. No arguing.',
      'There. Tucked in close. You can rest now.',
      'My little paws. Hold still; Mama has you.',
      'You may have this warm spot. Just this once. All right, perhaps twice.'
    ],
    death: [
      'Bramble! Come home, baby. I am right here.',
      'Oh, little one. Rest now. The trail can wait.',
      'You needed to come back sooner. Come close.'
    ],
    welcome: [
      'There you are, Bramble. Let me look at you.',
      'Home, little paws. Come closer.',
      'I heard you coming. The whole grove did.',
      'You smell like the creek and trouble.'
    ]
  },
  Clover: {
    stealBramble: ['Sorry, Bramble. I thought you were finished.', 'I was hungry. I should have asked first.', 'I can find another one. I just got there first.', 'I saved you the next one. Promise.'],
    eat: ['I found one! Look, Bramble!', 'This one is mine. I found it by the trail.', 'Good meal. I am staying close now.'],
    nuzzle: ['I was right here, Bramble.', 'You okay? I can stay beside you.', 'I heard you coming. Want me to walk with you?', 'You can lean on me. Just a little.'],
    protect: ['Behind me, Bramble. I see the guard.', 'I have this one. Keep your paws clear.', 'That one was getting too close to you.', 'Stay there. I am going around the side.'],
    attack: ['Got you. Keep moving, Bramble.', 'That one is slowing down.', 'I can hold it here.'],
    stagger: ['I need a moment. I am all right.', 'That was a hard shove. Give me a second.', 'I am getting back up. Stay close.'],
    home: ['All three home. Good.', 'Mama, Bramble made it back.', 'I stayed close like you said.']
  },
  Biscuit: {
    stealBramble: ['Mine now. You were too slow.', 'I saw it first. That makes it mine.', 'Mama is gonna like that I found food.', 'You can have the next one. Maybe.', 'I was not stealing. I was eating.'],
    eat: ['Found it. Keeping it.', 'Mmm. Nobody said I had to share.', 'That one was sitting there. I helped.'],
    nuzzle: ['What? I was not doing anything.', 'You can sit here. Not on my paws.', 'I was going to find you anyway.', 'Do not tell Clover I was being nice.'],
    attack: ['Too slow! I got it.', 'That one looked easy.', 'Watch this, Bramble.'],
    stagger: ['I meant to do that. Mostly.', 'Ow. That was rude.', 'I am fine. Do not look at me.'],
    home: ['Mama! Did you see me?', 'Next time I get more.', 'I found plenty. Clover saw.']
  },
  Visitors: {
    alert: ['Is that a bear cub?', 'Hey! That is not a dog.', 'Back up. Slowly. Slowly!', 'Where did the trail go?', 'Get the food inside. Now!', 'I thought bears stayed farther up the ridge.'],
    rare: ['This was not on the itinerary!', 'Keep the camera up—no, RUN!', 'Nobody said there would be a bear family.', 'I need a new map. Right now.']
  },
  'Park Ranger': { warning: ['Everyone back from the trail!', 'Stay behind me. Give the bear room!', 'I am calling this in. Keep moving.'] },
  'Camp Host': { warning: ['This is a restricted campsite!', 'Back away from the tents!', 'I said clear the campground!'] },
  'Security Officer': { warning: ['Hold it right there!', 'Do not come any closer!', 'I am warning you, bear!'] },
  'Animal Control Officer': { warning: ['Animal control! Keep your distance!', 'Do not approach the animal!', 'Give me room to work!'] },
  'Park Warden': { warning: ['Cut them off at the bend!', 'Watch the trail junction!', 'Do not let them reach the lot!'] },
  'Park superintendent': { alert: ['Clear the campground!', 'I want every visitor off this trail!', 'This closure was supposed to be simple.'] },
  'Expedition leader': { alert: ['The map never mentioned bears!', 'Stay with the group. Stay—where is everybody?', 'We are changing the route. Now.'] },
  'Retired ranger': { alert: ['Those tracks are older than the road.', 'The bears were here first. I told them.', 'I know that old trail. We should leave it alone.'] },
  'Documentary filmmaker': { alert: ['Keep rolling! Wait, RUN!', 'That is the shot. That is absolutely not the shot!', 'Camera down. Move!'] },
  'Camp Host': { warning: ['This is a restricted campsite!', 'Back away from the tents!', 'I said clear the campground!'] },
  'Security Officer': { warning: ['Hold it right there!', 'Do not come any closer!', 'I am warning you, bear!'] },
  'Animal Control Officer': { warning: ['Animal control! Keep your distance!', 'Do not approach the animal!', 'Give me room to work!'] },
  'Park Warden': { warning: ['Cut them off at the bend!', 'Watch the trail junction!', 'Do not let them reach the lot!'] }
});

export function createDialogueSystem(random = Math.random) {
  const lastIndex = new Map();
  const counts = new Map();

  function line(character, event, context = {}) {
    let owner = character;
    let key = event;
    if (event === 'hunt') {
      key = context.rare ? 'huntRare' : context.won ? 'huntWin' : 'huntLoss';
      owner = 'Mama';
    } else if (event === 'steal') {
      key = context.stole ? 'stealBramble' : 'eat';
    } else if (event === 'alert') {
      const aliases = { 'Security officer':'Security Officer', 'Animal control officer':'Animal Control Officer', 'Park warden':'Park Warden' };
      owner = context.rare && LINES[context.role]?.alert ? context.role : 'Visitors';
      key = context.rare && LINES[owner]?.alert ? 'alert' : context.rare ? 'rare' : 'alert';
    } else if (event === 'warning') {
      const aliases = { 'Security officer':'Security Officer', 'Animal control officer':'Animal Control Officer', 'Park warden':'Park Warden' };
      owner = aliases[context.role] || context.role || character;
      key = 'warning';
    }

    const pool = LINES[owner]?.[key] || [];
    if (!pool.length) return '';
    const memoryKey = owner + ':' + key;
    let index = Math.floor(Math.max(0, Math.min(.999999, Number(random()) || 0)) * pool.length);
    if (pool.length > 1 && lastIndex.get(memoryKey) === index) index = (index + 1) % pool.length;
    lastIndex.set(memoryKey, index);
    counts.set(memoryKey, (counts.get(memoryKey) || 0) + 1);
    return pool[index];
  }

  function count(character, event) { return counts.get(character + ':' + event) || 0; }
  function resetRun() { lastIndex.clear(); counts.clear(); }
  return Object.freeze({ line, count, resetRun });
}
