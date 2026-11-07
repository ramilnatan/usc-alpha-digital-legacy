export type MemberEventCategory =
  | 'Reunion'
  | 'Heritage'
  | 'Social'
  | 'Service'
  | 'Milestone'
  | 'Fellowship'
  | 'Alumni';

export interface MemberEventDetail {
  label: string;
  value: string;
}

export interface MemberEventCoverImage {
  src: string;
  alt: string;
}

export interface MemberEvent {
  id: string;
  title: string;
  category: MemberEventCategory;
  startsAt: string;
  venue: string;
  summary: string;
  description: string;
  coverImage: MemberEventCoverImage;
  isFeatured: boolean;
  additionalDetails: MemberEventDetail[];
}

export const MEMBER_EVENTS_SAMPLE_NOTICE =
  'Sample content for layout preview. These gatherings are not confirmed USC Alpha activities.';

/* Sample records only. Replace this array with the approved event source in a later phase. */
export const memberEvents: readonly MemberEvent[] = [
  {
    id: 'founders-night-reunion',
    title: "Founders' Night Reunion",
    category: 'Reunion',
    startsAt: '2026-12-12T18:00:00+08:00',
    venue: 'USC Talamban Campus, Cebu City',
    summary: 'An evening to honor the founding spirit of USC Alpha and welcome returning Skeptrons home.',
    description:
      'A sample evening program for returning members to reconnect, reflect on where the brotherhood began, and share the stories that shaped each generation.\n\nThe program is planned as a relaxed dinner with brief remarks from founding members and a walk through the chapter\'s archive of memories.',
    coverImage: {
      src: '/assets/images/school-img.webp',
      alt: 'The University of San Carlos Talamban campus building facade in the afternoon',
    },
    isFeatured: true,
    additionalDetails: [
      { label: 'Dress code', value: 'Smart casual' },
      { label: 'Program', value: 'Welcome remarks, heritage reflections, and dinner' },
    ],
  },
  {
    id: 'paddle-blessing-heritage-night',
    title: 'Paddle Blessing & Heritage Night',
    category: 'Heritage',
    startsAt: '2026-11-21T17:30:00+08:00',
    venue: 'Venue to be announced',
    summary: 'A quiet evening honoring the paddle and the traditions passed from one generation to the next.',
    description:
      'A sample heritage gathering centered on the chapter paddle, its symbols, and the meaning behind each engraving.\n\nMembers would share the stories connected to the paddle before a short ceremony closes the evening.',
    coverImage: {
      src: '/assets/images/USC_ALPHA_Paddle.jpg',
      alt: 'Engraved USC Alpha wooden paddle set against a deep green backdrop',
    },
    isFeatured: false,
    additionalDetails: [
      { label: 'Attire', value: 'Chapter colors' },
      { label: 'Organizer', value: 'Heritage committee (sample)' },
    ],
  },
  {
    id: 'brotherhood-dinner-under-the-stars',
    title: 'Brotherhood Dinner Under the Stars',
    category: 'Social',
    startsAt: '2027-01-23T19:00:00+08:00',
    venue: 'Cebu City, venue to be announced',
    summary: 'An open-air dinner for members and their families, with string lights and long tables.',
    description:
      'A sample outdoor dinner designed for conversation across generations. Members and their guests would gather for a shared meal, toasts, and time to catch up.',
    coverImage: {
      src: 'https://images.pexels.com/photos/18343643/pexels-photo-18343643.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
      alt: 'Guests dining outdoors at a long table under string lights',
    },
    isFeatured: false,
    additionalDetails: [
      { label: 'Attire', value: 'Cocktail or smart casual' },
      { label: 'Guests', value: 'Members and families' },
    ],
  },
  {
    id: 'community-service-day',
    title: 'Community Service Day',
    category: 'Service',
    startsAt: '2027-02-06T07:00:00+08:00',
    venue: 'Cebu City, sites to be announced',
    summary: 'A day of volunteering alongside neighbors, carrying the brotherhood beyond campus.',
    description:
      'A sample service day in which members volunteer together in the community. Activities, partner organizations, and sites would be confirmed before registration opens.',
    coverImage: {
      src: 'https://images.pexels.com/photos/8576117/pexels-photo-8576117.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
      alt: 'Three young friends laughing together indoors',
    },
    isFeatured: false,
    additionalDetails: [
      { label: 'What to bring', value: 'Comfortable clothes and water' },
      { label: 'Duration', value: 'Half day (sample)' },
    ],
  },
  {
    id: 'commencement-week-send-off',
    title: 'Commencement Week Send-Off',
    category: 'Milestone',
    startsAt: '2026-05-09T10:00:00+08:00',
    venue: 'USC Talamban Campus, Cebu City',
    summary: 'Graduating members were celebrated with a morning of photographs and well-wishes.',
    description:
      'A sample milestone gathering that celebrated graduating members as they stepped into the next chapter of their lives, with photographs and words of encouragement from older brothers.',
    coverImage: {
      src: 'https://images.pexels.com/photos/7944129/pexels-photo-7944129.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
      alt: 'Graduates in gowns sharing a joyful hug',
    },
    isFeatured: false,
    additionalDetails: [{ label: 'Highlights', value: 'Group photographs and a farewell toast' }],
  },
  {
    id: 'fellowship-night',
    title: 'Fellowship Night',
    category: 'Fellowship',
    startsAt: '2026-02-14T19:00:00+08:00',
    venue: 'Cebu City',
    summary: 'A relaxed night of good food, long conversations, and laughter shared among brothers.',
    description:
      'A sample fellowship evening for members to reconnect over a casual meal, with plenty of time for stories and new friendships.',
    coverImage: {
      src: 'https://images.pexels.com/photos/4783544/pexels-photo-4783544.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
      alt: 'Friends sharing pizza and conversation at a relaxed gathering',
    },
    isFeatured: false,
    additionalDetails: [{ label: 'Format', value: 'Casual dinner and open conversation' }],
  },
  {
    id: 'alumni-homecoming-dinner',
    title: 'Alumni Homecoming Dinner',
    category: 'Alumni',
    startsAt: '2025-10-18T18:30:00+08:00',
    venue: 'Cebu City',
    summary: 'Alumni returned for an evening dinner that bridged the chapter\'s earliest and newest members.',
    description:
      'A sample homecoming dinner for alumni and current members, bringing together multiple generations for a shared meal and remembrance of the chapter\'s early years.',
    coverImage: {
      src: 'https://images.pexels.com/photos/5738398/pexels-photo-5738398.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
      alt: 'Guests enjoying an outdoor dinner party with festive decor',
    },
    isFeatured: false,
    additionalDetails: [{ label: 'Attendance', value: 'Alumni and current members' }],
  },
];
