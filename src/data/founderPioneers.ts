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
  message: null,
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
    message: null,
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
    portraitAlt: 'Portrait of Brod. Engr. Clark R. Algallar, First Grand Skeptron of USC  Alpha, Batch 1990',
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

  'Brod. Engr. Clark R. Algallar\n1st Grand Skeptron\nUSC Alpha, Batch 1990',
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
      'Brod. Engr. Neil Banzon Meting\nFirst Master Initiator & Founding Member\nAlpha Kappa Rho – USC Alpha Chapter (1990)',
    ].join('\n\n'),
    messagePlaceholder:
      "This Pioneer's message will appear here once it has been supplied and approved.",
  },
];
