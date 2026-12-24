import { pick } from './random.js'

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

// What people say when they have seen a post about an earlier customer.
const HEARD_ONLINE = {
  bad: [
    (n) => `I saw ${n}’s post about you. I laughed so much that I had to come in.`,
    (n) => `I heard about you online! Are you the one who did that to ${n}?`,
    (n) => `${n} is my neighbour. We don’t talk about it. Just a normal haircut, please.`,
    (n) => `My friends dared me to come here after ${n}’s photos.`,
    (n) => `I read all the reviews. I think that ${n} was just unlucky.`,
  ],
  good: [
    (n) => `I saw ${n}’s photos on Hairbook. I want to look THAT good!`,
    (n) => `I heard about you online! ${n} will not stop posting about you.`,
    (n) => `${n} told everybody about you. I took two buses to get here.`,
  ],
}

export function greeting(posts) {
  const recent = posts.slice(-6)
  if (!recent.length || Math.random() < 0.45) return pick(GREETINGS)
  const post = pick(recent)
  return pick(HEARD_ONLINE[post.score >= 0.5 ? 'good' : 'bad'])(post.name)
}

export const CLOSING = ['Closed?! I have been here since the magazines were NEW!', 'But I was next!', 'Fine. I will cut it myself.', 'Honestly, this may be a lucky escape.']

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

// ---------------------------------------------------------------- Hairbook

const CAPTIONS = {
  thrilled: ['New hair, new me!! 😍', 'I have never looked this good. I have cancelled my plans so that I can look in the mirror.', 'Somebody stop me. Actually, don’t.', 'My own dog did not recognise me. BEST DAY EVER.', 'Five stars. I would let them cut my children’s hair.'],
  pleased: ['Got a haircut. It’s nice! I think it’s nice. Is it nice?', 'Not bad for a shop with DEATH in the name.', 'Went in scared and came out fine.', 'A perfectly good haircut. Nobody died.'],
  cross: ['I showed them a PHOTO.', 'I am not angry. I am just wearing a hat until spring.', 'It is a haircut in the sense that some hair was cut.', 'I would like to speak to whoever is in charge of the scissors.'],
  horrified: ['DO NOT GO TO THIS SHOP. LOOK AT ME. LOOK WHAT THEY DID.', 'Does anybody have a hat? Any hat. Please. I am behind the bins.', 'I asked for ONE thing.', 'I now have to renew my passport, my bus pass and my marriage.', 'They said “Ta-da!” They actually said “TA-DA!”', 'I have been crying in a car park for two hours. It isn’t even my car.', 'If you see me in the street, no you didn’t.'],
}

const BALD_CAPTIONS = ['A bird just landed on me and STAYED.', 'It is so cold. Has it always been this cold?', 'My husband walked straight past me. We have been married for 31 years.', 'I can feel the wifi on my head.', 'I went in for a haircut and came out as a thumb.', 'The bus driver asked if I wanted a ticket for the egg.']

const COMMENTS = {
  thrilled: ['STUNNING 😍', 'Wait, is this the same shop that did my cousin??', 'Omg where is this? Booking now.', 'You look ten years younger!', 'Ok but why is it called that', 'I’m jealous and I’m not hiding it.', 'Who is this film star and what did you do with my friend'],
  pleased: ['Looks good!', 'Oh nice, very neat.', 'Is it finished?', 'My nan has that one.', 'You survived!!', 'It suits your personality, I think.'],
  cross: ['Oh.', 'It’ll grow out, hun x', 'Was it dark in there?', 'Turn around, let me see the back. Actually don’t.', 'Did you pay for that??', 'I quite like the left bit.', 'Sending love. And a hat.'],
  horrified: ['HAHAHAHAHAHA', 'I’m so sorry but I’ve sent this to everyone', 'I just spat out my tea', 'Is this legal?', 'Is this the before or the after', 'Printing this out for the office', 'Mum please delete this, my friends can see it', 'I’m booking an appointment for my ex', 'Which part of the photo did they not understand 😭', 'You should sue. But wow.', 'I went there last week. We have a support group.', 'my eyes', 'Why did you let them keep going??'],
}

const REPLIES = {
  thrilled: ['Thank you! We are as surprised as you are.', 'You’re welcome! Please tell the police too.'],
  pleased: ['Thank you! We tried.', 'Another customer who can still go outside. 💈'],
  cross: ['Thank you for your feedback. It has been swept up with the hair.', 'The photo was blurry.'],
  horrified: ['All sales are final. So are all haircuts.', 'We offer 10% off your next visit. You will not need one for a while.', 'Please read the sign. It says DEATH.', 'It grows back.* *usually', 'We prefer the word “aerodynamic”.', 'Have you tried being happy about it?'],
}

const FANS = ['Linda', 'Big Dave', 'Auntie Carol', 'Steve from work', 'Jean', 'Mustafa', 'Nana Pat', 'Coach Rick', 'Dr. Okafor', 'Sandra', 'Little Tim', 'Father Michael', 'The Bus Driver', 'Greta', 'Paolo', 'Mrs. Whittle']

const several = (list, n) => [...list].sort(() => Math.random() - 0.5).slice(0, n)

/** What the customer writes about you online, and what everybody says about it. */
export function writePost(reaction, cut) {
  const bald = cut === 'The Full Egg' || cut === 'The Nearly Egg'
  const drama = { thrilled: 60, pleased: 12, cross: 35, horrified: 240 }[reaction]
  const people = several(FANS, 3)
  const comments = several(COMMENTS[reaction], 2 + Math.floor(Math.random() * 2)).map((text, i) => ({ who: people[i], text }))
  if (Math.random() < 0.55) comments.push({ who: 'Hair Salon of Death', text: pick(REPLIES[reaction]) })
  return {
    caption: pick(bald && reaction === 'horrified' && Math.random() < 0.6 ? BALD_CAPTIONS : CAPTIONS[reaction]),
    comments,
    likes: Math.round(drama * (0.5 + Math.random() * 1.5)) + 1,
  }
}
