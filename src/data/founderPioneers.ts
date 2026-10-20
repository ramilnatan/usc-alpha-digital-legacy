import founderPortrait from '@/assets/images/Founder.png';
import pioneer1Portrait from '@/assets/images/Pioneer_1.jpeg';
import pioneer2Portrait from '@/assets/images/Pioneer_2.jpeg';
import pioneer4Portrait from '@/assets/images/Pioneer_4.jpeg';

export type ProfileContent = {
  id: string;
  roleLabel: string;
  displayName: string;
  displayNameIsPlaceholder: boolean;
  foundingDetail: string | null;
  portraitPath: string | null;
  portraitAlt: string;
  messageHeading: string;
  message: string | null;
  messagePlaceholder: string;
};

export const founderProfile: ProfileContent = {
  id: 'founder',
  roleLabel: 'Founder / Organizer',
  displayName: 'Brod. Engr. Ramil Villegas Natan',
  displayNameIsPlaceholder: false,
  foundingDetail: 'Founded USC Alpha: September 12, 1990',
  portraitPath: founderPortrait,
  portraitAlt: 'Portrait of Engr. Ramil V. Natan, Founder and Organizer of USC Alpha',
  messageHeading: "Founder's Message",
  message: [
  'To my beloved brothers and sisters of USC Alpha and the generations of Skeptrons who will carry our legacy forward,',

  'When USC Alpha began its journey on September 12, 1990, we were laying the foundation of something greater than a chapter. We were beginning a brotherhood and sisterhood built on shared purpose, loyalty, responsibility, and the belief that together we could create something that would outlive our own generation. What we established was not meant to be remembered only as a date in history, but as a living commitment that every generation must protect and strengthen.',

  'As the years pass, I want you to remember one essential truth: the true strength of USC Alpha is not measured by how loudly we proclaim our brotherhood and sisterhood, but by how faithfully we live it. USC Alpha is more than a chapter we joined; it is a family we carry with us throughout our lives. Wherever life takes us, whatever challenges we face, and however many years pass, we should never forget that we belong to one another. A true brotherhood and sisterhood means knowing that even when life becomes difficult, we are not alone—that somewhere, a brother or sister is willing to listen, understand, encourage, and stand beside us. This is the spirit of the USC Alpha family: a bond that goes beyond our years in the university, beyond distance and time, and beyond the celebrations we share. It is a lifelong commitment to care for one another, to lift one another when we fall, and to make sure that no brother or sister feels forgotten or left behind.',

  'Before we speak of helping the wider community, let us first look within our own ranks. Somewhere among our brothers and sisters, someone may be facing financial hardship, family difficulties, illness, discouragement, or a struggle they cannot easily share with others. A brother or sister may smile in public while silently carrying a burden. We must never assume that everyone is doing well simply because no one has asked for help.',

  'Let our chapter be a place where asking for help is not a source of shame, where hardship is met with understanding rather than judgment, and where those who are able extend a hand to those who are struggling. Sometimes support means offering practical assistance. Sometimes it means helping someone find an opportunity, providing guidance, or simply reminding them that they do not have to face their difficulties alone. We may not be able to solve every problem, but we can choose not to turn away from one another.',

  'No brother or sister should feel forgotten by the very brotherhood and sisterhood they belong to. Our loyalty must mean more than wearing our colors, attending gatherings, or celebrating our history. It must be demonstrated through our actions, especially when helping someone brings no recognition, applause, or personal reward.',

  'To the future generations of USC Alpha, I entrust not only our name and history, but also the responsibility to preserve the spirit in which this chapter was established. Honor the past, take responsibility for the present, and prepare the next generation to carry the legacy forward. Let your membership be reflected in the way you treat one another, the integrity of your decisions, and the willingness to help a fellow Skeptron rise again when life brings them down.',

  'When we build a chapter where our own brothers and sisters are cared for, encouraged, and given the opportunity to stand on their feet again, our brotherhood becomes stronger in a way that no title or recognition can measure. From that strength, we can extend our hands to families, neighbors, and communities in need. Our humanitarian service will then come from a genuine spirit of solidarity—not merely from a desire to be seen doing good.',

  'My beloved brothers and sisters, history may record when USC Alpha began, but it is your everyday choices that will determine what our chapter becomes. May the generations that follow us inherit not only the story of our beginnings, but also a brotherhood and sisterhood that knows how to care, how to share responsibility, and how to stand beside its own when life becomes difficult.',

  'Let us preserve our legacy through compassion within our ranks, responsibility in our actions, and service beyond ourselves. May no generation forget that the value of our brotherhood is found in the lives we strengthen and the people we refuse to leave behind.',

  'May USC Alpha remain united in purpose, steadfast in its principles, and faithful to the responsibility we share with one another.',

  'Long live USC Alpha!',

  'Long live Alpha Kappa Rho!',

  'Engr. Ramil Villegas Natan\nFounder / Organizer\nUSC Alpha — September 12, 1990',
].join('\n\n'),

  messagePlaceholder:
    "The Founder's Message will appear here once it has been supplied and approved.",
};

export const pioneerProfiles: ProfileContent[] = [
  {
    id: 'pioneer-01',
    roleLabel: 'Pioneer 01',
    displayName: 'Brod. Edward "Ewa" Mosot',
    displayNameIsPlaceholder: false,
    foundingDetail: null,
    portraitPath: pioneer1Portrait,
    portraitAlt: 'Portrait of the first USC Alpha Pioneer (name to be supplied)',
    messageHeading: 'Message',
    message: [
  'My beloved Brod. Ewa,',

  'Whenever I remember the beginnings of USC Alpha, I cannot help but remember you—and your makulit ways. Hahahaha! Of all the memories I carry from those early days, one of the most unforgettable is how you kept pestering me about opening an AKRHO chapter at the University of San Carlos.',

  'I still remember that time when I was wearing my AKRHO T-shirt with the cartoon character Fido Dido, which was popular back then. You saw me wearing our fraternity shirt, approached me, and asked whether USC already had an AKRHO chapter. You even told me that you wanted to join if there was one. I answered you honestly: there was none yet. I was the only one at USC wearing that shirt and carrying that dream.',

  'But you did not stop there, Brod. Ewa! Hahahaha! Whenever we saw each other, you would bring it up again. We were batchmates in our third year of college and schoolmates in one subject, so I could hardly escape your friendly teasing. You kept encouraging me to open a chapter at USC. You were so persistent that your question became a familiar part of our encounters.',

  'Looking back now, I can smile at how that simple conversation became part of a much bigger story. Eventually, I returned home to Tacloban and spoke with our Mother Chapter. From there, the dream moved forward, and USC Alpha was born on September 12, 1990.',

  'Brod. Ewa, sometimes I wonder: what would have happened if you had not been so makulit? Perhaps that little dream would have taken a different path. Your repeated questions and friendly encouragement became part of the story I will always remember when I think about how USC Alpha began.',

  'But your story did not end with the founding of USC Alpha. With my blessing, you also helped organize other chapters, including Mabaling Chapter in Cebu and Hinunangan Chapter in Southern Leyte, together with our beloved Brod. John Dy Pelin. As I look back on that journey, I am proud that the legacy we began at USC continued to reach other places and bring more brothers and sisters into our fraternity.',

  'Today, I see the whole Province of Southern Leyte as part of the living lineage of USC Alpha—a branch of the family tree whose roots trace back to the chapter we established. What began as a dream at the University of San Carlos grew beyond our original campus, carried forward by brothers who helped the fraternity reach new communities. And you, Brod. Ewa, became part of that continuing story. Your role was not only in the memories of our beginnings, but also in helping that legacy grow.',

  'You may not have realized how deeply your persistence, friendship, and later contributions would become connected to our chapter’s history. What began with an AKRHO shirt, a question about whether USC had a chapter, and your repeated encouragement became part of a legacy that reached beyond the university and continued through generations.',

  'Today, as I look back on our beginnings, I remember you not only as Pioneer 1, but as my batchmate, my schoolmate, my fellow Skeptron, and the brother whose makulit spirit remains part of my personal story of USC Alpha. Your place in our history is not merely a name recorded on a page. You are part of the memories, conversations, and experiences that shaped our journey from the very beginning.',

  'And, Brod. Ewa, there is something I miss that I cannot easily put into words. Before you passed away, we still had our conversations. We could chat, exchange thoughts, and stay connected as brothers and friends. Back then, I never imagined that one day those conversations would come to an end—not because we had run out of things to say, but because you would no longer be here to answer me.',

  'Now, when I think of you, I remember those chats with a different kind of feeling. I wish I could still send you a message and receive a reply. I wish I could hear from you again, even if it were just another one of your familiar, makulit remarks. It is painful to realize that I can no longer talk with you as I once did. There are moments when I would give anything to have just one more conversation with you, one more chance to laugh about the old days, or one more opportunity to tell you how much your friendship meant to me.',

  'But although our conversations have ended in this life, the memories we shared have not disappeared. I can still tell our story. I can still remember your persistence, honor your contributions, and smile when I think about the brother who kept asking me to open a chapter at USC. In this way, I can continue speaking about you, even though I can no longer speak with you.',

  'To our USC Alpha brothers and sisters, let us remember Brod. Ewa with affection and gratitude. Let us remember the person behind the name, the humor behind the memories, and the role he played in the growth of our fraternity. Our legacy is not made only of dates, chapters, and milestones; it is also made of friendships, sacrifices, and the people whose lives became part of our shared history.',

  'Rest peacefully, my beloved Brod. Ewa. Thank you for being part of my journey, for your friendship, for your makulit ways, and for helping carry the legacy of our fraternity beyond its beginnings. I will always remember you with a smile, even when that smile comes with tears.',

  'Brod. Ewa, you may have left us, but you will never be erased from our story. I can no longer chat with you, but I can still speak of you. I can no longer hear your replies, but I can still carry our memories. And whenever I tell the story of how USC Alpha began and how its legacy grew, a part of that story will always be yours.',

  'With brotherly love, gratitude, and remembrance,\n\nEngr. Ramil Villegas Natan\nFounder / Organizer\nUSC Alpha — September 12, 1990',
].join('\n\n'),

    messagePlaceholder:
      "This Pioneer's message will appear here once it has been supplied and approved.",
  },
  {
    id: 'pioneer-02',
    roleLabel: 'Pioneer 02',
    displayName: 'Brod. Engr. Clark Ramirez Algallar',
    displayNameIsPlaceholder: false,
    foundingDetail: '1st Grand Skeptron — USC Alpha, Batch 1990',
    portraitPath: pioneer2Portrait,
    portraitAlt: 'Portrait of Brod. Engr. Clark R. Algallar, First Grand Skeptron of USC  Alpha, Founding Member 1990',
    messageHeading: 'A Message to the Next Generation of USC Alpha',
    
    message: [
  'To my beloved brothers and sisters of the University of San Carlos Alpha Chapter,',

  'Thirty-six years ago, when the first stone was laid in this chapter in 1990, the campus was a completely different battlefield. We did not have the luxury of numbers, a united network of fraternal community, or a celebrated name. We had only a simple, urgent mission: to defend our honor, stand our ground, and protect the burning fire of a brotherhood that many sought to suppress. We were young, tested by intense rivalries, and forged in an era when survival demanded absolute grit.',

  'But the greatest lesson the past has taught us is this: strength is not measured by the battles you fight on the street, but by the legacy you build for your community. Through the historic convergence of the Five Fingers of Cebu, including our beloved founder, Brod Engineer Ramil V. Natan, and our early councils, we realized that isolation was our weakness and unity was our ultimate power. USC Alpha has been transformed from a defensive campus unit into the Mother Chapter of Cebu because we chose organization over chaos, discipline over impulse, and the true weight of our 13 Doctrines over fleeting pride.',

  'To the next generation of Skeptron leaders sitting in the halls of USC today: the shield you carry was paid for by the sweat, sacrifices, and unyielding loyalty of those who came before you. Do not let that shield rust in complacency! Your battlefield is no longer the streets—it is the classrooms, the boardrooms, and the communities that look to Alpha Kappa Rho for humanitarian hope. Let us lead with humility, earning respect through service.',

  'Let us guard our reputation fiercely through academic excellence, professional integrity, and civic contributions. And let us eradicate the old vices, building a true brotherhood on mentorship, guidance, and mutual upliftment—never through physical harm.',

  'We fought the hard battles of yesterday so that you could lead the humanitarian triumphs of tomorrow. Look back to our history for grounding, but look forward to the future for your destination. Pull each other onward to success, and keep the fire burning!',

  'Long live the Mother Chapter!',

  'Long live Alpha Kappa Rho!',

  'Brod. Engr. Clark R. Algallar\n1st Grand Skeptron\nUSC Alpha, Founding Member 1990',
].join('\n\n'),

    messagePlaceholder:
      "Brod Clark's approved message will appear here.",
  },
  {
    id: 'pioneer-03',
    roleLabel: 'Pioneer 03',
    displayName: 'Brod. Dondon Oberes',
    displayNameIsPlaceholder: false,
    foundingDetail: null,
    portraitPath: null,
    portraitAlt: 'Portrait of the third USC Alpha Pioneer (name to be supplied)',
    messageHeading: 'Message',
    message: null,
    messagePlaceholder:
      "This Pioneer's message will appear here once it has been supplied and approved.",
  },
  {
    id: 'pioneer-04',
    roleLabel: 'Pioneer 4',
    displayName: 'Brod. Engr. Neil Banzon Meting',
    displayNameIsPlaceholder: false,
    foundingDetail: 'First Master Initiator & Founding Member — Alpha Kappa Rho – USC Chapter (1990)',
    portraitPath: pioneer4Portrait,
    portraitAlt: 'Portrait of Brod. Engr. Neil Banzon Meting, Pioneer 4 of USC Alpha',
    messageHeading: 'Message',
    message: [
      'To my fellow Skeptrons dinhi sa Cebu, when we planted the seeds of the Alpha Kappa Rho - University of San Carlos chapter back in 1990, we built it on an unbreakable foundation of brotherhood and loyalty. Standing as one of the five founding members and taking on the immense responsibility as your First Master Initiator remains one of the proudest chapters of my life. I will always honor Brod Ramil Natan for his vision in bringing this great fraternity to USC and recruiting us to spark that initial flame.',
      'Today, I look at the landscape of Akrho Cebu and see a brotherhood facing complex challenges that require serious, disciplined organization. We did not weather the early storms of our founding years just to see our unity fracture in the face of modern hurdles. Panahon na sa mga current generation to step up, realign the ranks, and remember the strict core principles of the Skeptron order. True leadership means confronting these internal and external challenges head-on.. not with division or reckless pride, but with the impenetrable solidarity that defined our early days.',
      'Awhagon ta mo to look back at our roots, honor the heavy legacy we forged in the halls of USC Alpha, and move forward as one cohesive force. The bloodline of Akrho is strong, but it demands your absolute commitment to keep the fire burning the right way.',
      'Long live Alpha Kappa Rho, and may we continue to conquer all challenges as one solid Cebu mother chapter.',
      'Brod. Engr. Neil Banzon Meting\nFirst Master Initiator\nUSC Alpha, Founding Member 1990',
    ].join('\n\n'),
    messagePlaceholder:
      "This Pioneer's message will appear here once it has been supplied and approved.",
  },
];
