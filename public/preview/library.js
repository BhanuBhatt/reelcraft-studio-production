export const library=[
  ['orbit','Beyond Earth','Science','Cinematic','What if you|left Earth?','Why is space so quiet?','Above the atmosphere, sound has no air to travel through.','Astronauts talk over radio waves instead.'],
  ['bloom','Mind Garden','Psychology','Collage','Inside your|mind','Why does a song get stuck in your head?','A tiny cue brings the melody back.','Sometimes, listening to the whole song breaks the loop.'],
  ['ocean','Into the Blue','Nature','Documentary','Ocean|secrets','What makes a wave break?','In shallow water the bottom of a wave slows down.','The crest races ahead and tips right over.'],
  ['warrior','The Last Samurai','History','Cinematic','The last|samurai','How did the samurai era end?','In the 1870s Japan built a national army.','A new military system replaced the warrior class.'],
  ['coin','Money Moves','Business','3D Objects','Money|talks','What makes compound interest different?','The interest you earn joins your starting balance.','Next time you earn interest on both.'],
  ['trail','Off the Map','Travel','Documentary','Into the|wild','Why do mountains look blue from far away?','Light scatters in the air between you and the peak.','The more air you look through, the bluer the view.'],
  ['race','Full Throttle','Sports','Cinematic','Built for|speed','Why do race cars sit so low?','A low center of gravity helps when cornering.','Downforce also keeps the tires on the track.'],
  ['citrus','Fresh Squeeze','Food','3D Objects','A splash|of citrus','Where does the smell of an orange come from?','Tiny pockets of oil live in the peel.','Break the peel and they burst into the air.'],
  ['pisa','Hidden History','History','Collage','Why Pisa|leans','Why does the tower of Pisa lean?','Soft soil sank unevenly beneath the foundation.','Engineers removed soil from the higher side to reduce the tilt.'],
  ['goat','Ek Bakra Aur UP Ki Kursi','Commentary','Cinematic','Ek bakra|aur UP','Sabse pehle bakra khayenge!','₹10,000 ki baat TV tak pahunch gayi.','Par UP ki kursi itni khaas kyun hai?']
].map(([id,name,category,style,title,...lines],i)=>({id,name,category,style,title,lines,length:[24,18,32,27,16,30,20,15,24,12][i],src:'assets/'+id+'.webp'}))

export const styles=['Auto style','Cinematic','Collage','Documentary','3D Objects']
export const topics=['Why is space completely silent?', 'Why do we get songs stuck in our heads?', 'What makes an ocean wave break?', 'The last days of the samurai', 'How compound interest works', 'Why do mountains look blue?', 'How race cars stay on the road', 'Why do oranges smell so fresh?', 'The story of the leaning tower of Pisa','Ek Bakra Aur UP Ki Kursi']
export const plans=[
  {title:'Free',price:0,term:'forever',tag:'Try your first ideas.',cta:'Create for free',items:['2 AI storyboards per month','8 starter templates','Image prompts and manual uploads','HTML / GSAP editor','Local 1080p export, no watermark']},
  {title:'Starter',price:9,term:'for 7 days',tag:'A week to try the full editor.',cta:'Try Starter for ₹9',items:['5 AI storyboards for the week','All motion templates','Image prompts and manual uploads','Voice sync and automatic SFX','Brand kit and custom captions','Local 1080p export, no watermark']},
  {title:'Creator Pro',price:199,term:'for 30 days',tag:'For a steady publishing schedule.',cta:'Choose Creator Pro',items:['30 AI storyboards for 30 days','Everything in Starter','AI image generation credits','Cloud rendering credits','Scene-by-scene AI edits','Local 1080p export, no watermark']}
]
export const faq=[
 ['Does the ₹9 trial renew automatically?', 'No. Starter is a single seven-day pass. At the end of the week your account returns to Free unless you choose another pass.'],
 ['Can I use my own images and voiceover?', 'Yes. Every plan includes image uploads and voiceover import. Free and Starter also give you a prompt to copy for each scene. Creator Pro adds in-studio image generation.'],
 ['What counts as an AI storyboard?', 'One storyboard turns an idea or script into a set of scenes. Editing text, changing the timing and adding your own media do not use another storyboard.'],
 ['Can I still use HTML and GSAP?', 'Yes. Open Code mode from the Create screen to keep working with your own animations. Open editor runs your HTML in an isolated preview. Use window.STUDIO_TIMELINE to connect your GSAP timeline to the player.'],
 ['Can I buy a plan today?', 'This is a design preview. Prices, allowances and features are proposed. No money is collected and choosing a plan does not create a subscription.']
]


export const sampleHooks={
  goat:['₹10,000 mile. Bakra tension mein kyun hai?','Iss election mein bakre ki kya galti thi?'],
  orbit:['Would you hear an explosion in space?','A rocket can explode in complete silence.'],
  bloom:['Why is your brain replaying that one chorus?','That song ended hours ago. Why is it still playing?'],
  ocean:['Why do waves fall over near the beach?','Watch the bottom of a wave as it meets the shore.'],
  warrior:['What happened to Japan’s warriors?','An entire warrior class lost its place in a changing Japan.'],
  coin:['Can your interest earn interest?','The second round of interest changes everything.'],
  trail:['These mountains aren’t really blue.','What changes when you walk closer to a distant mountain?'],
  race:['Why are race cars so close to the ground?','Ever tried taking a sharp turn at racing speed?'],
  citrus:['Can you smell an orange before you peel it?','That first spray of orange peel is full of oil.'],
  pisa:['What stopped this tower from falling?','This famous tilt started with a problem underground.']
}
