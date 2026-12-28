// Plain-language text for the organ views and for well-known parts.
//
// Written for this atlas at general textbook level. It has NOT been reviewed
// by a medical professional; the About dialog says so. Keep it descriptive:
// what a structure is and what it does, no advice.

/** One paragraph per organ view, keyed by the organ id in the manifest. */
export const ORGAN_TEXT: Record<string, string> = {
  heart:
    'The heart is a muscular pump about the size of a fist, set slightly left of centre in the chest. Its right side sends blood to the lungs to pick up oxygen; its left side sends that blood to the rest of the body. Four valves keep the flow going one way, and the coronary arteries on its surface feed the heart muscle itself.',
  brain:
    'The brain weighs about 1.3 kilograms and holds roughly 86 billion nerve cells. The folded outer layer, the cortex, handles thought, movement, sensation and language. Beneath it sit clusters of nerve cells that relay signals and shape movement, memory and emotion. The cerebellum at the back coordinates movement, and the brainstem keeps breathing and heartbeat going.',
  mouth:
    'The mouth is where digestion starts. Teeth break food up, the tongue moves it about and carries many of the taste buds, and the palate forms the roof that divides the mouth from the nose. Three pairs of large salivary glands wet the food: one in front of each ear, one under each side of the jaw and one under the tongue. The lips and cheeks are drawn as one lining, so use “Cut away” to see the teeth and tongue behind it.',
  lungs:
    'The lungs fill most of the chest on either side of the heart. Air comes down the windpipe, which splits again and again into smaller airways ending in tiny air sacs. There oxygen passes into the blood and carbon dioxide passes out. The right lung has three lobes and the left has two, leaving room for the heart.',
  stomach:
    'The stomach is a muscular bag tucked under the ribs, mostly on the left. Food arrives from the food pipe at its upper end. The walls squeeze and churn the food with acid and enzymes until it is a thick liquid, then let it out a little at a time through a ring of muscle into the duodenum, the start of the small intestine. This stomach was traced by software from the CT scan of the woman this body was made from. It has a view of its own because the large intestine in this body was drawn separately and lies partly where the stomach is.',
  liver:
    'The liver is the largest organ inside the body, sitting under the right ribs. It filters blood arriving from the gut, stores sugar and vitamins, breaks down toxins and drugs, and makes bile to help digest fat. Bile drains through a tree of ducts to the gallbladder and the small intestine. The liver is described in eight segments, each with its own blood supply.',
  eyes:
    'Each eye is a ball about 24 millimetres across. Light passes through the clear cornea and the lens, which focus it onto the retina at the back. The retina turns light into nerve signals, and the optic nerve carries them to the brain. Six small muscles around each eye turn it, and the two eyes move together.',
  skull:
    'The skull is made of 22 bones. Eight of them form the rounded case that protects the brain; the rest form the face. In adults all but the lower jaw are locked together along seams called sutures. Openings in the skull let nerves and blood vessels through, and the upper and lower jaws hold the teeth.',
  spine:
    'The spine is a column of 33 bones called vertebrae: 7 in the neck, 12 behind the chest, 5 in the lower back, then the fused sacrum and tailbone. Discs of tough cartilage between them absorb shock and let the back bend. The spinal cord runs through a canal down the middle, protected by the bone.',
  ribcage:
    'The rib cage is 12 pairs of ribs joined to the spine at the back. The upper seven pairs attach to the breastbone through their own bars of cartilage, the next three share cartilage, and the last two end free. The cage protects the heart and lungs and moves with every breath to change the size of the chest.',
  hand:
    'The hand has 27 bones: 8 small wrist bones in two rows, 5 palm bones, and 14 finger bones. The thumb has two finger bones and each other finger has three. The many small joints, and the thumb that can swing across the palm, are what allow both a strong grip and fine handling.',
  arm:
    'The arm hangs from the shoulder blade and collarbone, which tie it to the trunk. One bone, the humerus, runs from shoulder to elbow; two, the radius and ulna, run from elbow to wrist and cross over each other when the palm turns down. The wrist has 8 small bones in two rows, the palm 5, and the fingers 14. In this set each finger is one piece, so the separate finger bones are not named.',
  foot:
    'The foot has 26 bones: 7 at the ankle and heel, 5 long midfoot bones, and 14 toe bones. Together they form arches that spread body weight and act as a spring when walking. The heel bone is the largest, and the ankle bone above it carries the whole weight of the body down from the shin.',
  kidneys:
    'The two kidneys sit at the back of the abdomen, each about the size of a fist. They filter the blood, about 180 litres a day, keeping water and salts in balance and removing waste as urine. Urine forms in the pyramids, drips from their tips into cup-shaped spaces, collects in the central funnel, and drains down the ureter to the bladder.',
  uterus:
    'The uterus is a hollow, muscular organ in the pelvis, about the size of a small pear. On either side an ovary releases eggs and makes hormones, and a tube carries each egg towards the uterus. The lower end, the cervix, opens into the vagina. Bands of tissue called ligaments hold these organs in place.',
  breast:
    'The breast lies over the chest muscles. Inside are 15 to 20 lobes of gland tissue that can make milk, each drained by a duct that opens at the nipple. Fat fills the space between the lobes and gives the breast most of its size, and bands of fibrous tissue run through it to the skin for support.',
};

// One note per well-known structure. The first pattern that matches a part's
// name wins, so specific patterns come before general ones. Each note names
// its subject, so it still reads correctly on a part that lies within it.
const NOTES: [RegExp, string][] = [
  // heart
  [/mitral valve|mitral/, 'The mitral valve has two leaflets and sits between the left atrium and the left ventricle. It closes when the ventricle squeezes, so blood cannot flow back.'],
  [/tricuspid/, 'The tricuspid valve has three leaflets and sits between the right atrium and the right ventricle. It stops blood flowing back when the ventricle squeezes.'],
  [/aortic valve/, 'The aortic valve sits at the exit of the left ventricle. Its three cusps open to let blood into the aorta and close to stop it falling back.'],
  [/pulmonary valve/, 'The pulmonary valve sits at the exit of the right ventricle and lets blood out towards the lungs, but not back.'],
  [/papillary muscle/, 'Papillary muscles stand inside the ventricles. Fine cords run from them to the valve leaflets and hold the leaflets shut under pressure.'],
  [/interventricular septum/, 'The interventricular septum is the thick muscular wall between the left and right ventricles.'],
  [/interatrial septum/, 'The interatrial septum is the thin wall between the left and right atria.'],
  [/left (cardiac )?ventricle|cavity of left ventricle/, 'The left ventricle has the thickest wall of the four chambers. It pumps oxygen-rich blood into the aorta and on to the whole body.'],
  [/right (cardiac )?ventricle|cavity of right ventricle/, 'The right ventricle pumps oxygen-poor blood through the pulmonary trunk to the lungs.'],
  [/left (cardiac )?atrium|cavity of left atrium/, 'The left atrium receives oxygen-rich blood from the lungs through the pulmonary veins and passes it to the left ventricle.'],
  [/right (cardiac )?atrium|cavity of right atrium/, 'The right atrium receives oxygen-poor blood returning from the body and passes it to the right ventricle.'],
  [/coronary sinus/, 'The coronary sinus is a wide vein at the back of the heart. It collects blood that has fed the heart muscle and empties into the right atrium.'],
  [/coronary artery/, 'The coronary arteries branch from the start of the aorta and run over the surface of the heart, supplying the heart muscle with blood.'],
  [/cardiac vein/, 'The cardiac veins drain blood from the heart muscle, mostly into the coronary sinus.'],
  [/pulmonary trunk/, 'The pulmonary trunk carries oxygen-poor blood out of the right ventricle and splits into the left and right pulmonary arteries.'],
  [/pulmonary arter/, 'The pulmonary arteries carry oxygen-poor blood from the heart to the lungs. They are the only arteries that carry oxygen-poor blood.'],
  [/pulmonary vein/, 'The pulmonary veins carry oxygen-rich blood from the lungs back to the left atrium.'],
  [/superior vena cava/, 'The superior vena cava is the large vein that returns blood from the head, arms and upper chest to the right atrium.'],
  [/inferior vena cava/, 'The inferior vena cava is the largest vein in the body. It returns blood from the legs and abdomen to the right atrium.'],
  [/arch of aorta|aortic arch/, 'The aortic arch curves over the top of the heart. The arteries to the head and arms branch from it.'],
  [/ascending aorta/, 'The ascending aorta is the first stretch of the aorta as it leaves the left ventricle. The coronary arteries branch from its base.'],
  [/\baorta\b/, 'The aorta is the main artery of the body. It leaves the left ventricle, arches over the heart and runs down in front of the spine.'],
  [/carotid artery/, 'The carotid arteries run up each side of the neck and are the main blood supply to the head and brain.'],
  [/jugular vein/, 'The jugular veins drain blood from the head and neck back towards the heart.'],
  [/femoral artery/, 'The femoral artery is the main artery of the thigh, carrying blood down to the leg.'],
  [/renal artery/, 'The renal arteries branch from the aorta, one to each kidney. About a fifth of the blood the heart pumps passes through them.'],
  [/renal vein/, 'The renal veins carry filtered blood from the kidneys back to the inferior vena cava.'],
  [/portal vein|portal/, 'The portal vein carries blood from the stomach, intestines and spleen to the liver, so that the liver sees what was absorbed before the rest of the body does.'],
  [/hepatic vein/, 'The hepatic veins drain blood from the liver into the inferior vena cava.'],
  [/hepatic artery/, 'The hepatic artery brings oxygen-rich blood to the liver. It supplies about a quarter of the liver\'s blood; the portal vein supplies the rest.'],

  // brain
  [/hippocamp/, 'The hippocampus lies deep in the temporal lobe and is needed to form new memories of facts and events.'],
  [/amygdal/, 'The amygdala is an almond-shaped cluster of nerve cells in the temporal lobe, involved in fear and in attaching emotion to memories.'],
  [/hypothalam/, 'The hypothalamus is a small region at the base of the brain that controls body temperature, hunger, thirst and sleep, and directs the pituitary gland.'],
  [/\bthalam(us|ic)\b/, 'The thalamus sits at the centre of the brain. Nearly all signals from the senses pass through it on their way to the cortex.'],
  [/caudate nucleus|of caudate/, 'The caudate nucleus is a curved mass of nerve cells beside the lateral ventricle. It is part of the basal ganglia, which help start and smooth out movement.'],
  [/putamen/, 'The putamen is part of the basal ganglia, a group of deep structures that help control movement and learned habits.'],
  [/globus pallidus|pallidum/, 'The globus pallidus is part of the basal ganglia and carries their output on towards the thalamus.'],
  [/substantia nigra/, 'The substantia nigra is a dark band in the midbrain whose nerve cells make dopamine. Losing these cells causes Parkinson\'s disease.'],
  [/corpus callosum/, 'The corpus callosum is a broad band of about 200 million nerve fibres that joins the left and right halves of the brain.'],
  [/internal capsule/, 'The internal capsule is a dense sheet of nerve fibres carrying signals between the cortex and the brainstem and spinal cord.'],
  [/fornix/, 'The fornix is an arch of nerve fibres that carries signals out of the hippocampus.'],
  [/cerebell|vermis/, 'The cerebellum sits at the back of the brain, under the cerebrum. It fine-tunes movement, balance and posture.'],
  [/\bpons\b|pontine/, 'The pons is the bulging middle part of the brainstem. It links the cerebellum with the rest of the brain and helps control breathing and sleep.'],
  [/medulla oblongata/, 'The medulla oblongata is the lowest part of the brainstem, continuous with the spinal cord. It controls heartbeat, breathing and blood pressure.'],
  [/midbrain|colliculus/, 'The midbrain is the top of the brainstem. It handles reflexes of the eyes and ears and carries signals between the brain and spinal cord.'],
  [/choroid plexus/, 'The choroid plexus is the tissue inside the ventricles that makes the fluid surrounding the brain and spinal cord.'],
  [/lateral ventricle/, 'The lateral ventricles are a pair of fluid-filled spaces, one in each half of the brain. The fluid made here cushions the brain and spinal cord.'],
  [/third ventricle/, 'The third ventricle is a narrow fluid-filled space in the midline of the brain, between the two halves of the thalamus.'],
  [/fourth ventricle/, 'The fourth ventricle is a fluid-filled space between the brainstem and the cerebellum. Fluid leaves it to flow around the brain and spinal cord.'],
  [/precentral gyrus/, 'The precentral gyrus holds the primary motor cortex, which sends out the commands for voluntary movement.'],
  [/postcentral gyrus/, 'The postcentral gyrus holds the primary sensory cortex, which receives touch, pressure, temperature and pain from the body.'],
  [/superior temporal gyrus/, 'The superior temporal gyrus contains the hearing areas of the cortex and, usually on the left, an area important for understanding speech.'],
  [/cingulate/, 'The cingulate gyrus wraps around the corpus callosum on the inner face of each half of the brain. It is involved in emotion, attention and pain.'],
  [/\binsula/, 'The insula is cortex folded deep inside the side of the brain. It is involved in taste, awareness of the body\'s inner state, and emotion.'],
  [/cuneus|calcarine|occipital (gyrus|lobe|pole)/, 'The occipital lobe at the back of the brain holds the visual cortex, where signals from the eyes are first processed.'],
  [/frontal (gyrus|lobe|pole)/, 'The frontal lobe is the front part of the cortex. It handles planning, decision-making, speech and voluntary movement.'],
  [/temporal (gyrus|lobe|pole)/, 'The temporal lobe lies at the side of the brain, behind the temple. It handles hearing, language and memory.'],
  [/parietal (lobule|lobe)/, 'The parietal lobe sits behind the frontal lobe. It combines touch, body position and vision to build a sense of space.'],
  [/olfactory bulb/, 'The olfactory bulb sits under the frontal lobe and receives the nerve fibres for smell from the nose.'],
  [/optic chiasm/, 'At the optic chiasm, half of the fibres from each optic nerve cross to the other side, so that each half of the brain sees the opposite half of the view.'],
  [/optic nerve/, 'The optic nerve carries about a million nerve fibres from the retina to the brain.'],
  [/pineal/, 'The pineal gland is a pea-sized gland deep in the brain that makes melatonin, the hormone that helps set the sleep cycle.'],
  [/pituitary|hypophysis/, 'The pituitary gland hangs beneath the brain. Its hormones control growth and direct other hormone glands, including the thyroid and adrenals.'],
  [/spinal cord/, 'The spinal cord carries signals between the brain and the body and handles simple reflexes on its own. A pair of spinal nerves leaves at each segment.'],
  [/sciatic nerve/, 'The sciatic nerve is the thickest nerve in the body. It runs from the lower back down the back of the thigh and supplies most of the leg.'],
  [/vagus nerve/, 'The vagus nerve runs from the brainstem to the heart, lungs and gut, slowing the heart and driving digestion.'],

  // airways and lungs
  [/trachea/, 'The trachea, or windpipe, carries air from the voice box to the lungs. C-shaped rings of cartilage hold it open.'],
  [/carina/, 'The carina is the ridge where the trachea splits into the two main bronchi.'],
  [/main bronchus/, 'A main bronchus carries air into each lung. The right one is wider and steeper than the left.'],
  [/bronch(us|i)\b|bronchus/, 'The bronchi are the branching airways inside the lungs. Each lobe, and then each segment of a lobe, has its own bronchus.'],
  [/bronchopulmonary segment/, 'A bronchopulmonary segment is a wedge of lung with its own airway and artery. The right lung has ten and the left has eight to ten.'],
  [/lobe of (left |right )?lung/, 'A lobe is one of the main divisions of a lung. The right lung has three lobes and the left has two.'],
  [/hilum of lung/, 'The hilum of the lung is the gap on its inner face where the airways, arteries and veins enter and leave.'],
  [/epiglott/, 'The epiglottis is a leaf-shaped flap of cartilage that folds over the voice box during swallowing, keeping food out of the airway.'],
  [/thyroid cartilage/, 'The thyroid cartilage is the largest cartilage of the voice box. Its front edge forms the Adam\'s apple.'],
  [/cricoid/, 'The cricoid cartilage is a complete ring at the bottom of the voice box, just above the trachea.'],
  [/arytenoid/, 'The arytenoid cartilages are a small pair that the vocal cords attach to. Swivelling them opens and closes the cords.'],
  [/diaphragm$|^diaphragm/, 'The diaphragm is the dome of muscle under the lungs. It flattens to draw air in and is the main muscle of breathing.'],

  // liver and digestion
  [/gallbladder/, 'The gallbladder is a small pouch under the liver that stores and concentrates bile, releasing it after a meal.'],
  [/cystic duct/, 'The cystic duct connects the gallbladder to the bile ducts.'],
  [/common bile duct/, 'The common bile duct carries bile from the liver and gallbladder to the first part of the small intestine.'],
  [/hepatic duct/, 'The hepatic ducts drain bile out of the liver.'],
  [/pancreatic duct/, 'The pancreatic duct carries digestive juice from the pancreas into the small intestine.'],
  [/pancrea/, 'The pancreas lies behind the stomach. It makes digestive juices and the hormones insulin and glucagon, which control blood sugar.'],
  [/caudate lobe/, 'The caudate lobe is a small lobe at the back of the liver, wrapped partly around the inferior vena cava.'],
  [/segment of liver|liver segment|(antero|postero|supero|infero)\w* segment|hepatovenous segment/, 'The liver is divided into eight segments. Each has its own branch of the portal vein, hepatic artery and bile duct, so a single segment can be removed.'],
  [/\bliver\b/, 'The liver filters blood from the gut, stores energy, breaks down toxins and makes bile.'],
  [/stomach/, 'The stomach is a muscular bag that churns food with acid and enzymes before passing it to the small intestine.'],
  [/esophagus|oesophagus|food pipe/, 'The esophagus is the muscular tube that carries food from the throat to the stomach.'],
  [/duodenum/, 'The duodenum is the first, C-shaped part of the small intestine. Bile and pancreatic juice enter here.'],
  [/jejunum/, 'The jejunum is the middle part of the small intestine, where most nutrients are absorbed.'],
  [/ileum/, 'The ileum is the last and longest part of the small intestine. It absorbs vitamin B12 and bile salts.'],
  [/appendix/, 'The appendix is a narrow, finger-like pouch attached to the start of the large intestine.'],
  [/cecum/, 'The cecum is the pouch at the start of the large intestine, where the small intestine empties into it.'],
  [/\bcolon\b/, 'The colon is the main part of the large intestine. It absorbs water and salts and forms stool.'],
  [/rectum/, 'The rectum is the last part of the large intestine, where stool is held before leaving the body.'],
  [/spleen/, 'The spleen sits under the left ribs. It filters the blood, removes old red blood cells and is part of the immune system.'],
  [/thymus/, 'The thymus lies behind the breastbone. It is where a kind of white blood cell, the T cell, matures; it shrinks after childhood.'],
  [/tonsil/, 'The tonsils are patches of immune tissue at the back of the throat that sample what is breathed in and swallowed.'],

  // eye
  [/cornea/, 'The cornea is the clear front window of the eye. It does about two thirds of the eye\'s focusing.'],
  [/\blens\b/, 'The lens sits behind the iris and changes shape to focus on near or far objects.'],
  [/\biris\b/, 'The iris is the coloured ring of muscle that widens and narrows the pupil to control how much light enters.'],
  [/pupil/, 'The pupil is the opening in the middle of the iris through which light enters the eye.'],
  [/fovea/, 'The fovea is a tiny pit at the centre of the retina, packed with cone cells. It gives the sharpest vision.'],
  [/macula/, 'The macula is the central patch of the retina, used for detailed and colour vision.'],
  [/optic disc/, 'The optic disc is where the optic nerve leaves the eye. It has no light-sensing cells, which makes the blind spot.'],
  [/retina/, 'The retina lines the back of the eye. Its rod and cone cells turn light into nerve signals.'],
  [/sclera/, 'The sclera is the tough white outer coat of the eye.'],
  [/choroid(?! plexus)/, 'The choroid is a layer rich in blood vessels between the retina and the sclera. It feeds the outer retina.'],
  [/ciliar/, 'The ciliary body is a ring of muscle behind the iris. It changes the shape of the lens and makes the fluid at the front of the eye.'],
  [/vitreous/, 'The vitreous is the clear gel that fills the eyeball behind the lens and keeps its shape.'],
  [/aqueous/, 'The aqueous humor is the watery fluid in front of the lens. It feeds the cornea and lens and sets the pressure inside the eye.'],
  [/conjunctiva/, 'The conjunctiva is the thin clear membrane covering the white of the eye and lining the eyelids.'],
  [/lacrimal gland/, 'The lacrimal gland sits above the outer corner of the eye and makes tears.'],
  [/superior oblique/, 'The superior oblique muscle runs through a small pulley of cartilage and turns the eye down and outwards.'],
  [/inferior oblique/, 'The inferior oblique muscle turns the eye up and outwards.'],
  [/lateral rectus/, 'The lateral rectus muscle turns the eye outwards, away from the nose.'],
  [/medial rectus/, 'The medial rectus muscle turns the eye inwards, towards the nose.'],
  [/superior rectus/, 'The superior rectus muscle turns the eye upwards.'],
  [/inferior rectus/, 'The inferior rectus muscle turns the eye downwards.'],
  [/levator palpebrae/, 'The levator palpebrae muscle lifts the upper eyelid.'],

  // mouth
  [/parotid/, 'The parotid glands are the largest salivary glands. One lies in front of each ear and drains into the cheek.'],
  [/submandibular gland/, 'The submandibular glands lie under each side of the lower jaw and send saliva to the floor of the mouth.'],
  [/sublingual gland/, 'The sublingual glands lie under the tongue. They are the smallest of the three large pairs of salivary glands.'],
  [/fungiform|circumvallate/, 'Papillae are the small bumps on the tongue. Many of them, these included, carry taste buds.'],
  [/^(dorsal |ventral |posterior part of )?tongue$/, 'The tongue is a muscle covered in a rough lining. It moves food, shapes speech and carries many of the taste buds.'],
  [/gingiva/, 'The gingiva, or gum, is the firm tissue that covers the jaw around the base of the teeth.'],
  [/hard palate/, 'The hard palate is the bony front part of the roof of the mouth. It divides the mouth from the nose.'],
  [/soft palate/, 'The soft palate is the movable back part of the roof of the mouth. It rises when you swallow, so that food does not go up into the nose.'],
  [/buccal mucosa/, 'This is the lining of the cheeks, drawn here in one piece with the lips.'],
  [/greater omentum/, 'The greater omentum is an apron of fatty tissue that hangs in front of the intestines.'],
  // skull and teeth
  [/mandible/, 'The mandible is the lower jaw, the only skull bone that moves. It holds the lower teeth.'],
  [/maxilla/, 'The maxilla is the upper jaw. It holds the upper teeth and forms part of the eye socket, the nose and the roof of the mouth.'],
  [/frontal bone/, 'The frontal bone forms the forehead and the roof of the eye sockets.'],
  [/parietal bone/, 'The two parietal bones form the top and sides of the skull.'],
  [/occipital bone/, 'The occipital bone forms the back and base of the skull. The spinal cord passes through the large opening in it.'],
  [/temporal bone/, 'The temporal bone forms the side of the skull around the ear and houses the organs of hearing and balance.'],
  [/sphenoid/, 'The sphenoid is a butterfly-shaped bone in the middle of the skull base. The pituitary gland sits in a hollow on top of it.'],
  [/ethmoid/, 'The ethmoid is a light, spongy bone between the eye sockets. The nerves of smell pass through it.'],
  [/zygomatic/, 'The zygomatic bone is the cheekbone.'],
  [/nasal bone/, 'The two nasal bones form the bridge of the nose.'],
  [/vomer/, 'The vomer is a thin bone forming the lower back part of the wall that divides the nose.'],
  [/hyoid/, 'The hyoid is a U-shaped bone in the neck that supports the tongue. It is the only bone not joined to another bone.'],
  [/incisor/, 'Incisors are the flat front teeth, used for cutting food.'],
  [/canine tooth|\bcanine\b/, 'Canines are the pointed teeth beside the incisors, used for tearing food.'],
  [/premolar/, 'Premolars sit between the canines and the molars and are used for crushing food.'],
  [/molar/, 'Molars are the broad back teeth, used for grinding food.'],

  // spine and chest
  [/nucleus pulposus/, 'The nucleus pulposus is the soft, jelly-like centre of a disc. The tough outer ring holds it in.'],
  [/intervertebral dis[ck]/, 'An intervertebral disc is a pad of cartilage with a soft centre. It sits between two vertebrae, absorbs shock and lets the spine bend.'],
  [/^atlas$|\(atlas\)|first cervical vertebra/, 'The atlas is the first neck vertebra. The skull rests on it, and nodding happens at the joint between them.'],
  [/^axis$|\(axis\)|second cervical vertebra/, 'The axis is the second neck vertebra. A peg on it lets the atlas, and the head, turn from side to side.'],
  [/cervical vertebra/, 'The seven cervical vertebrae form the neck. They are the smallest and most mobile vertebrae.'],
  [/thoracic vertebra/, 'The twelve thoracic vertebrae sit behind the chest. Each carries a pair of ribs.'],
  [/lumbar vertebra/, 'The lumbar vertebrae of the lower back are the largest, because they carry the most weight.'],
  [/sacrum/, 'The sacrum is five vertebrae fused into one wedge-shaped bone. It joins the spine to the hip bones.'],
  [/coccyx/, 'The coccyx, or tailbone, is three to five small vertebrae fused at the bottom of the spine.'],
  [/manubrium/, 'The manubrium is the top part of the breastbone. The collarbones and the first ribs join it.'],
  [/xiphoid/, 'The xiphoid process is the small pointed tip at the bottom of the breastbone.'],
  [/sternum/, 'The sternum, or breastbone, is the flat bone down the middle of the chest that the ribs attach to.'],
  [/costal cartilage/, 'Costal cartilages are bars of cartilage that join the ribs to the breastbone and let the chest expand.'],
  [/\brib\b/, 'A rib is a curved bone that runs from the spine around the chest. There are twelve on each side.'],

  // limbs
  [/clavicle/, 'The clavicle, or collarbone, struts between the breastbone and the shoulder blade and holds the shoulder out from the chest.'],
  [/scapula/, 'The scapula, or shoulder blade, is a flat triangular bone on the back of the chest that carries the shoulder socket.'],
  [/humerus/, 'The humerus is the bone of the upper arm, from the shoulder to the elbow.'],
  [/\bradius\b/, 'The radius is the forearm bone on the thumb side. It rolls around the ulna to turn the palm up or down.'],
  [/\bulna\b/, 'The ulna is the forearm bone on the little-finger side. Its upper end forms the point of the elbow.'],
  [/scaphoid/, 'The scaphoid is a wrist bone at the base of the thumb, and the wrist bone most often broken in a fall.'],
  [/metacarpal/, 'The five metacarpals are the bones of the palm, one leading to each finger.'],
  [/phalanx of .*(finger|thumb|hand)|phalanx of (left |right )?(index|middle|ring|little)/, 'The finger bones are called phalanges. The thumb has two and each other finger has three.'],
  [/hip bone|ilium|ischium|pubis/, 'The hip bone is three bones, the ilium, ischium and pubis, fused into one. The two hip bones and the sacrum make up the pelvis.'],
  [/femur/, 'The femur, or thigh bone, is the longest and strongest bone in the body.'],
  [/patella(?!r)/, 'The patella, or kneecap, sits inside the tendon at the front of the knee and improves the leverage of the thigh muscles.'],
  [/tibia(?!l)/, 'The tibia, or shin bone, is the larger of the two lower-leg bones and carries the body\'s weight.'],
  [/fibula(?!r)/, 'The fibula is the slender bone on the outer side of the lower leg. It carries little weight but anchors muscles and steadies the ankle.'],
  [/calcaneus/, 'The calcaneus is the heel bone, the largest bone of the foot.'],
  [/\btalus\b/, 'The talus is the ankle bone. It sits between the shin and the heel and passes the body\'s weight down to the foot.'],
  [/metatarsal/, 'The five metatarsals are the long bones of the midfoot, one leading to each toe.'],
  [/phalanx of .*(toe|foot)/, 'The toe bones are called phalanges. The big toe has two and each other toe has three.'],
  [/anterior cruciate/, 'The anterior cruciate ligament runs through the middle of the knee and stops the shin bone sliding forwards under the thigh bone.'],
  [/posterior cruciate/, 'The posterior cruciate ligament runs through the middle of the knee and stops the shin bone sliding backwards.'],
  [/menisc/, 'A meniscus is a C-shaped pad of cartilage in the knee that cushions the joint and spreads the load.'],
  [/patellar ligament/, 'The patellar ligament joins the kneecap to the shin bone and passes on the pull of the thigh muscles.'],
  [/calcaneal tendon|achilles/, 'The calcaneal, or Achilles, tendon joins the calf muscles to the heel. It is the thickest tendon in the body.'],

  // muscles
  [/rectus femoris/, 'The rectus femoris is one of the four quadriceps muscles on the front of the thigh. It straightens the knee and helps lift the thigh.'],
  [/vastus/, 'The vastus muscles are three of the four quadriceps muscles on the front of the thigh. They straighten the knee.'],
  [/biceps femoris|semitendinosus|semimembranosus/, 'This is one of the hamstring muscles at the back of the thigh, which bend the knee and pull the thigh back.'],
  [/gluteus maximus/, 'The gluteus maximus is the large muscle of the buttock. It straightens the hip, as in climbing stairs or rising from a chair.'],
  [/gastrocnemius/, 'The gastrocnemius is the two-headed calf muscle. It points the foot down, as in standing on tiptoe.'],
  [/soleus/, 'The soleus lies under the gastrocnemius in the calf and points the foot down. It works steadily during standing.'],
  [/sartorius/, 'The sartorius is the longest muscle in the body, running across the front of the thigh from the hip to the inner knee.'],
  [/rectus abdominis/, 'The rectus abdominis is the paired strap of muscle down the front of the abdomen. It bends the trunk forwards.'],
  [/biceps brachii/, 'The biceps brachii is the muscle on the front of the upper arm. It bends the elbow and turns the palm upwards.'],
  [/triceps brachii/, 'The triceps brachii is the muscle on the back of the upper arm. It straightens the elbow.'],
  [/deltoid/, 'The deltoid is the muscle capping the shoulder. It lifts the arm away from the body.'],
  [/pectoralis major/, 'The pectoralis major is the large chest muscle. It pulls the arm across and in front of the body.'],
  [/latissimus dorsi/, 'The latissimus dorsi is the broad muscle of the back. It pulls the arm down and back, as in a pull-up.'],
  [/trapezius/, 'The trapezius is the kite-shaped muscle of the upper back and neck. It moves and steadies the shoulder blade.'],
  [/sternocleidomastoid/, 'The sternocleidomastoid runs from behind the ear to the breastbone and collarbone. It turns and tilts the head.'],
  [/masseter/, 'The masseter is the main chewing muscle. It closes the jaw and can be felt at the angle of the jaw when the teeth are clenched.'],
  [/temporalis/, 'The temporalis is a fan-shaped chewing muscle on the side of the head. It closes the jaw, its rear part pulls the jaw back, and it can be felt moving at the temple.'],
  [/lateral pterygoid/, 'The lateral pterygoid is a short chewing muscle deep behind the cheek. It pulls the lower jaw forwards and helps open the mouth.'],
  [/medial pterygoid/, 'The medial pterygoid is a chewing muscle on the inner side of the lower jaw. It works with the masseter on the outer side to close the jaw.'],
  [/deep back muscles/, 'The deep back muscles run alongside the spine from the pelvis upwards. They hold the back upright and bend it backwards and to the side. This set stops at the base of the neck, where the tracing ended.'],
  [/quadratus lumborum/, 'The quadratus lumborum runs from the top of the hip bone to the lowest rib. It helps bend the trunk to the side and steadies the lower back.'],

  // kidneys and bladder
  [/renal papilla/, 'A renal papilla is the tip of a pyramid, where finished urine drips out into a cup-shaped calyx.'],
  [/renal pyramid/, 'The renal pyramids are cone-shaped blocks in the inner kidney. They hold the tubes that concentrate urine.'],
  [/renal column/, 'The renal columns are strips of outer kidney tissue that run inwards between the pyramids and carry blood vessels.'],
  [/renal cortex|cortex of kidney/, 'The renal cortex is the outer layer of the kidney, where blood is first filtered.'],
  [/renal pelvis/, 'The renal pelvis is the funnel at the centre of the kidney that collects urine and leads into the ureter.'],
  [/caly[xc]/, 'The calyces are cup-shaped spaces that catch urine from the pyramids and pass it on to the renal pelvis.'],
  [/kidney capsule|capsule of kidney/, 'The kidney capsule is the thin, tough coat around the kidney.'],
  [/hilum of kidney/, 'The hilum of the kidney is the notch on its inner side where the artery, vein and ureter enter and leave.'],
  [/ureteral orifice/, 'The ureteral orifices are the two openings where the ureters empty into the bladder.'],
  [/ureter/, 'The ureter is the narrow muscular tube, about 25 centimetres long, that carries urine from a kidney to the bladder.'],
  [/urinary bladder|bladder/, 'The urinary bladder is a muscular bag in the pelvis that stores urine until it is passed.'],
  [/urethra/, 'The urethra is the tube that carries urine from the bladder out of the body.'],
  [/kidney/, 'The kidneys filter the blood, balance water and salts, and remove waste as urine.'],
  [/adrenal|suprarenal gland/, 'The adrenal glands sit on top of the kidneys. They make adrenaline and cortisol, among other hormones.'],
  [/thyroid gland/, 'The thyroid gland sits at the front of the neck. Its hormones set how fast the body uses energy.'],

  // uterus, ovaries, breast
  [/round ligament of uterus/, 'The round ligament runs from the uterus through the groin and helps keep the uterus tilted forwards.'],
  [/broad ligament/, 'The broad ligament is a wide fold of tissue that drapes over the uterus, tubes and ovaries and connects them to the side walls of the pelvis.'],
  [/ovarian ligament|ligament of ovary/, 'The ligaments of the ovary anchor it to the uterus and to the wall of the pelvis.'],
  [/uterosacral|cardinal ligament/, 'These ligaments run from the cervix to the walls of the pelvis and are the main support of the uterus.'],
  [/cervi(x|cal os)|cervicovaginal/, 'The cervix is the narrow lower end of the uterus. Its canal opens into the vagina.'],
  [/fimbria/, 'The fimbriae are finger-like fringes at the open end of the uterine tube. They sweep the released egg into the tube.'],
  [/uterine tube|fallopian/, 'The uterine tube carries an egg from the ovary to the uterus. Fertilisation usually happens in the tube.'],
  [/\bovary\b/, 'The ovaries store and release eggs and make the hormones estrogen and progesterone.'],
  [/fundus of uterus/, 'The fundus is the domed top of the uterus, above the openings of the two tubes.'],
  [/uterus|uterine segment/, 'The uterus is a hollow organ with a thick muscular wall. Its lining thickens and is shed in each menstrual cycle, and a pregnancy grows inside it.'],
  [/\bvagina\b/, 'The vagina is the muscular canal that leads from the cervix to the outside of the body.'],
  [/lactiferous duct/, 'The lactiferous ducts carry milk from the lobes of the breast to the nipple.'],
  [/lactiferous sinus/, 'A lactiferous sinus is a widening of a milk duct just behind the nipple.'],
  [/mammary lobe/, 'The lobes of the breast are clusters of gland tissue that make milk. Each breast has 15 to 20.'],
  [/areolar tubercle/, 'The areolar tubercles are small glands in the areola whose oily secretion protects the skin of the nipple.'],
  [/areola/, 'The areola is the ring of darker skin around the nipple.'],
  [/nipple/, 'The nipple is where the milk ducts open onto the surface of the breast.'],
  [/suspensory ligaments?$/, 'The suspensory ligaments are fibrous bands running through the breast from the chest wall to the skin, giving it support.'],
  [/breast fat/, 'Fat fills the space around the gland tissue and gives the breast most of its size and shape.'],
  [/prostate/, 'The prostate is a gland below the bladder that adds fluid to semen.'],
  [/testis/, 'The testes make sperm and the hormone testosterone.'],
  [/^skin$/, 'The skin is the body\'s largest organ. It keeps water in and germs out, senses touch and temperature, and helps control body heat.'],
];

/** A short note for a part, if its name matches a well-known structure. */
export function noteFor(name: string): string | null {
  const lower = name.toLowerCase();
  // A vessel or nerve named after an organ ("uterine artery") is not that organ.
  const vessel = VESSEL_NAME.test(lower);
  for (const [pattern, note] of NOTES) {
    if (vessel && !VESSEL_PATTERN.test(pattern.source)) continue;
    if (pattern.test(lower)) return note;
  }
  return null;
}

const VESSEL_NAME = /\b(artery|arteries|vein|veins|nerve|nerves|branch|tributary)\b/;
const VESSEL_PATTERN = /arter|vein|vena|aort|nerve|portal|trunk|sinus/;
