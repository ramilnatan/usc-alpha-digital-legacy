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
  foundingDetail: 'Founding date: September 12, 1990',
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
    message: null,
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
      '— Neil Banzon Meting, First Master Initiator & Founding Member, Alpha Kappa Rho – USC Chapter (1990)',
    ].join('\n\n'),
    messagePlaceholder:
      "This Pioneer's message will appear here once it has been supplied and approved.",
  },
];
