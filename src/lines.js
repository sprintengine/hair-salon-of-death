export const pick = (list) => list[Math.floor(Math.random() * list.length)]

export const GREETINGS = [
  'Hello! Is this the place with all the screaming?',
  'I do not have an appointment. Is that all right?',
  'My usual hairdresser moved away very suddenly.',
  'I found you online. There was only one review, and it was just the word "why".',
  'You come highly recommended by my enemy.',
  'I have a big date tonight. No pressure!',
  'I saw the word DEATH on the sign. I assume that is just branding.',
  'I have never had a bad haircut in my life.',
]

export const WAITING = ['Hello?', 'Is it my turn?', 'These magazines are from 1994.', 'Why is there so much hair on the floor?', 'I can wait.', 'Lovely chairs.']

// What people in the chair say as an unwanted shave gets worse.
export const REMARKS = [
  [0.02, ['Was that the trimmer?', 'Ooh, that felt cold.', 'That sounded like a big piece.']],
  [0.15, ['I can feel a breeze.', 'Is it meant to be this draughty?', 'You are being very thorough.']],
  [0.4, ['My head feels so light!', 'Why are people pointing through the window?', 'You have gone very quiet.']],
  [0.7, ['There IS still some hair, isn’t there?', 'I think I can hear my own scalp.', 'Why is there no mirror in here?']],
  [0.93, ['I feel extremely aerodynamic.', 'You would tell me if something was wrong, wouldn’t you?']],
]

const BY_CUT = {
  'The Full Egg': ['WHAT IS THIS?! I AM AN EGG!', 'WHERE IS IT?! WHERE IS MY HAIR?!', 'I ASKED FOR A HAIRCUT, NOT A HEAD!', 'MY HEAD IS A KNEE!'],
  'The Half Egg': ['WHY IS THERE ONLY HALF?!', 'DID YOU GET BORED?!', 'I CAN ONLY BE SEEN FROM ONE SIDE NOW!'],
  'The Wrong Half': ['MY LEFT! MY OTHER LEFT!', 'THAT WAS THE HALF THAT I LIKED!'],
  'The Runway': ['A PLANE COULD LAND ON THIS!', 'YOU MOWED ME! YOU MOWED ME LIKE A LAWN!'],
  'The Monk': ['I DID NOT TAKE ANY VOWS!', 'WHY DO I LOOK LIKE A MONK?!'],
  'The Surprise Mohawk': ['I HAVE A FUNERAL TODAY!', 'I AM AN ACCOUNTANT!'],
  'The Nearly Egg': ['WHAT ARE THESE BITS?! WHY DID YOU LEAVE THESE BITS?!', 'I LOOK LIKE A COCONUT!'],
  'The Moth Attack': ['THERE ARE HOLES! WHY ARE THERE HOLES?!', 'DID SOMETHING EAT ME?!'],
  'The Absolutely Nothing': ['You did not do anything.', 'It is exactly the same. I watched you stand there.'],
}

export function reactionLine(score, cut) {
  if (score >= 0.75) return pick(['I LOVE IT! I look like a film star!', 'Oh my goodness, I am GORGEOUS!', 'I am going to walk past my ex’s house. TWICE.', 'You are an artist!'])
  if (score >= 0.5) return pick(['That is quite nice, actually.', 'Good! I think. Yes. Good.', 'My mum will like it.'])
  if (BY_CUT[cut]) return pick(BY_CUT[cut])
  if (score >= 0.3) return pick(['It is… a haircut.', 'I will be wearing a hat for a while.', 'Did you look at the photo at all?'])
  return pick(['What… what is this?', 'I am telling EVERYONE about this!', 'I had a photo! I SHOWED you a photo!', 'My lawyer has better hair than this!'])
}

export function gossip(rep) {
  if (rep < 25) return pick(['Don’t look in the window. Keep walking.', 'That is where it happened to Susan.', 'I heard they keep the hair.', 'Cross the road. Cross the ROAD.', 'My cousin went in there with hair.'])
  if (rep < 60) return pick(['Is that place any good?', 'I might get a haircut.', 'Interesting name for a salon.'])
  return pick(['That is the BEST salon in town!', 'I heard there is a queue.', 'I would sell my car for that haircut.'])
}
