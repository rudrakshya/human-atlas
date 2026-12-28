// Where the facts in the journeys come from.
//
// Every page here is published by a body of the United States government,
// and each publisher says its text may be reused freely (see the README for
// what each one says and how it asks to be credited). A step of a journey
// names the pages it rests on by the short names below. The wording of the
// journeys is this atlas's own; a sentence that none of these pages supports
// does not belong in a step.
//
// `by` is the publisher as it is shown under a step, `title` the page or the
// set of pages, and `url` where it opens.

const SEER = 'SEER Training Modules';

export const SOURCES = {
  // National Cancer Institute, SEER Training Modules. A module is several pages; the title and address are those of its first.
  'seer-digestive': { by: SEER, title: 'Introduction to the Digestive System', url: 'https://training.seer.cancer.gov/anatomy/digestive/' },
  'seer-respiratory': { by: SEER, title: 'Introduction to the Respiratory System', url: 'https://training.seer.cancer.gov/anatomy/respiratory/' },
  'seer-cardiovascular': { by: SEER, title: 'Introduction to the Cardiovascular System', url: 'https://training.seer.cancer.gov/anatomy/cardiovascular/' },
  'seer-ugi': { by: SEER, title: 'UGI Tract Anatomy', url: 'https://training.seer.cancer.gov/ugi/anatomy/' },
  'seer-colorectal': { by: SEER, title: 'Anatomy (colorectal module)', url: 'https://training.seer.cancer.gov/colorectal/anatomy/' },
  'seer-lung': { by: SEER, title: 'Anatomy (lung module)', url: 'https://training.seer.cancer.gov/lung/anatomy/' },

  // National Institute of Diabetes and Digestive and Kidney Diseases.
  'niddk-digestive': { by: 'NIDDK', title: 'Your Digestive System & How it Works', url: 'https://www.niddk.nih.gov/health-information/digestive-diseases/digestive-system-how-it-works' },
  'niddk-kidneys': { by: 'NIDDK', title: 'Your Kidneys & How They Work', url: 'https://www.niddk.nih.gov/health-information/kidney-disease/kidneys-how-they-work' },
  'niddk-gas': { by: 'NIDDK', title: 'Symptoms & Causes of Gas in the Digestive Tract', url: 'https://www.niddk.nih.gov/health-information/digestive-diseases/gas-digestive-tract/symptoms-causes' },

  // National Institute of Dental and Craniofacial Research.
  'nidcr-saliva': { by: 'NIDCR', title: 'Saliva & Salivary Gland Disorders', url: 'https://www.nidcr.nih.gov/health-info/saliva-salivary-gland-disorders' },

  // National Institute on Deafness and Other Communication Disorders.
  'nidcd-voice': { by: 'NIDCD', title: 'Taking Care of Your Voice', url: 'https://www.nidcd.nih.gov/health/taking-care-your-voice' },

  // National Heart, Lung, and Blood Institute. The first two are sets of pages.
  'nhlbi-lungs': { by: 'NHLBI', title: 'How the Lungs Work', url: 'https://www.nhlbi.nih.gov/health/lungs' },
  'nhlbi-heart': { by: 'NHLBI', title: 'How the Heart Works', url: 'https://www.nhlbi.nih.gov/health/heart' },
  'nhlbi-blood-donor': { by: 'NHLBI', title: 'World Blood Donor Day', url: 'https://www.nhlbi.nih.gov/news/2021/world-blood-donor-day' },
  'nhlbi-hemolytic-anemia': { by: 'NHLBI', title: 'Hemolytic Anemia', url: 'https://www.nhlbi.nih.gov/health/anemia/hemolytic-anemia' },

  // MedlinePlus, National Library of Medicine: health topic summaries and MedlinePlus Genetics.
  'medlineplus-carbohydrates': { by: 'MedlinePlus', title: 'Carbohydrates', url: 'https://medlineplus.gov/carbohydrates.html' },
  'medlineplus-proteins': { by: 'MedlinePlus', title: 'Dietary Proteins', url: 'https://medlineplus.gov/dietaryproteins.html' },
  'medlineplus-fats': { by: 'MedlinePlus', title: 'Dietary Fats', url: 'https://medlineplus.gov/dietaryfats.html' },
  'medlineplus-blood': { by: 'MedlinePlus', title: 'Blood', url: 'https://medlineplus.gov/blood.html' },
  'medlineplus-hbb': { by: 'MedlinePlus Genetics', title: 'HBB gene', url: 'https://medlineplus.gov/genetics/gene/hbb/' },
  'medlineplus-hba2': { by: 'MedlinePlus Genetics', title: 'HBA2 gene', url: 'https://medlineplus.gov/genetics/gene/hba2/' },

  // National Institute of General Medical Sciences.
  'nigms-blood': { by: 'NIGMS', title: 'Archived: Roses Are Red and So Is . . . Blood?', url: 'https://nigms.nih.gov/biobeat/2019/02/roses-are-red-and-so-is-blood' },

  // Food and Drug Administration.
  'fda-oximeter': { by: 'FDA', title: 'Pulse Oximeter Basics', url: 'https://www.fda.gov/consumers/consumer-updates/pulse-oximeters-and-oxygen-concentrators-what-know-about-home-oxygen-therapy' },

  // National Oceanic and Atmospheric Administration, JetStream.
  'noaa-atmosphere': { by: 'NOAA JetStream', title: 'The Atmosphere', url: 'https://www.noaa.gov/jetstream/atmosphere' },
};
