// Plain-language text for the tissue plates, cells and molecules.
//
// Written for this atlas at general textbook level. It has NOT been reviewed
// by a medical professional; the About dialog says so. Keep it descriptive:
// what a structure is and what it does, no advice.

/** One paragraph per view, keyed by "<kind>/<id>" as in the catalogue. */
export const DEEP_TEXT: Record<string, string> = {
  'tissue/kidney-nephron':
    'A nephron is the working unit of the kidney; each kidney has about a million. Blood is filtered at the renal corpuscle, and the filtered fluid then runs through a long tubule that takes back most of its water, salt and sugar. What is left drains into collecting ducts as urine.',
  'tissue/kidney-filter':
    'The renal corpuscle is where urine starts. Blood enters a knot of capillaries, the glomerulus, and pressure pushes water and small molecules out through the capillary wall into the cup around it. Podocytes wrap the capillaries with interlocking feet that form the last layer of the filter; blood cells and large proteins stay behind.',
  'tissue/kidney-collecting-duct':
    'Collecting ducts carry urine from many nephrons toward the centre of the kidney and make the last adjustments to it. Principal cells take back water and sodium under the control of hormones. Intercalated cells release acid or bicarbonate to keep the acidity of the blood steady.',
  'tissue/colon-crypt':
    'The lining of the large intestine is folded into millions of narrow pits called crypts. Stem cells at the bottom divide constantly. Their daughter cells move up the wall, become cells that absorb water and salts or goblet cells that make mucus, and are shed at the top after a few days.',
  'tissue/liver-lobule':
    'The liver is built from lobules, roughly six-sided columns about a millimetre across. Blood from the gut and from the hepatic artery enters at the corners, flows past plates of hepatocytes through wide capillaries called sinusoids, and leaves by a vein at the centre. Bile made by the hepatocytes flows the opposite way, out to ducts at the corners.',
  'tissue/airway-gland':
    'Glands in the wall of the larger airways make the fluid and mucus that line them. Serous cells release a watery fluid carrying proteins that kill microbes, and mucous cells add mucus. Muscle-like cells wrapped round the gland squeeze the mixture up a duct to the airway surface, where it traps dust and germs.',
  'tissue/lung-alveolus':
    'An alveolus is one of the hundreds of millions of air sacs where the lung exchanges gases. Its wall is mostly thin, flat type 1 cells lying against capillaries, so air and blood are less than a thousandth of a millimetre apart. Type 2 cells make surfactant, a film that stops the sac collapsing as it empties.',
  'tissue/parotid-gland':
    'The parotid, in front of each ear, is the largest salivary gland. Its secreting units are made of serous cells, which produce thin, watery saliva rich in amylase, the enzyme that starts to digest starch. Ducts then adjust the salt content of the saliva on its way to the mouth.',
  'tissue/sublingual-gland':
    'The sublingual glands lie under the tongue and are the smallest of the three pairs of large salivary glands. Their saliva is mostly mucus, thick and slippery, which coats food and the lining of the mouth.',
  'tissue/submandibular-gland':
    'The submandibular glands sit beneath the lower jaw and make most of the saliva produced between meals. They hold both serous and mucous cells, so their saliva is a mix of watery, enzyme-carrying fluid and mucus.',
  'tissue/pancreas-islet':
    'Scattered through the pancreas are about a million islets, small clusters of hormone-making cells with a rich blood supply. Beta cells release insulin, which lowers blood sugar. Alpha cells release glucagon, which raises it. Delta cells release somatostatin, which restrains both.',
  'tissue/pancreas-acinus':
    'Most of the pancreas makes digestive juice. Acinar cells are grouped like berries round a tiny duct and release enzymes that break down protein, fat and starch. Duct cells add fluid rich in bicarbonate, which neutralises stomach acid when the juice reaches the small intestine.',
  'tissue/prostate-gland':
    'The prostate is made of many small glands set in muscle and connective tissue. Luminal cells lining each gland release a fluid that forms part of semen, and basal cells beneath them renew the lining. Smooth muscle round the glands contracts to expel the fluid.',
  'tissue/skin-dermal-papilla':
    'Where the dermis meets the epidermis it rises in small peaks called dermal papillae. They hold loops of capillaries that feed the epidermis, which has no blood vessels of its own, and fibroblasts that make the collagen that gives skin its strength.',
  'tissue/skin-fingertip-ridge':
    'On the fingertips the epidermis is thick and thrown into ridges, the pattern seen as fingerprints. Cells are born in the basal layer, fill with keratin as they are pushed upward, and die to form the tough surface. Merkel cells here sense fine touch, melanocytes make pigment, and Langerhans cells watch for infection.',
  'tissue/hair-follicle':
    'A hair grows from a follicle, a tube of epidermis reaching down into the dermis. Cells in the matrix at its base divide quickly and harden with keratin to form the hair shaft, and melanocytes give it colour. A sebaceous gland oils the hair, and a tiny muscle can pull it upright.',
  'tissue/intestine-villus':
    'The lining of the small intestine is covered in villi, finger-like projections up to a millimetre tall that multiply its surface. Enterocytes on the surface absorb nutrients, which pass into the capillaries and the lymph vessel inside each villus. Immune cells in the core guard this large exposed surface.',
  'tissue/spleen-red-pulp':
    'Red pulp makes up most of the spleen and works as a filter for blood. Blood seeps through cords of tissue and has to squeeze back into the circulation through narrow slits. Old, stiff red cells fail to pass and are broken down by macrophages, which recycle their iron.',
  'tissue/spleen-white-pulp':
    'White pulp is the immune tissue of the spleen, wrapped like a sleeve round its small arteries. T cells lie closest to the artery, and B cells form follicles beside them. When they meet foreign material carried in the blood, B cells multiply in germinal centres and mature into cells that make antibodies.',
  'tissue/thymus-lobule':
    'The thymus, behind the breastbone, is where T cells mature. Young T cells enter the outer cortex of each lobule and are tested by epithelial cells as they move toward the inner medulla. Those that cannot read the body’s own marker molecules, or that react against the body itself, are removed. Only a few in every hundred leave as working T cells.',

  'cell/red-blood-cell':
    'A red blood cell is a disc about 8 micrometres across, dimpled on both faces. It has no nucleus and is packed with roughly 270 million haemoglobin molecules, which carry oxygen. The dimpled shape gives a large surface for gases to cross and lets the cell fold to pass through capillaries narrower than itself. This surface is computed from the measured average shape; it is not a scan of one cell.',
  'cell/purkinje-neuron':
    'Purkinje cells are the large output neurons of the cerebellum, the part of the brain that coordinates movement. Each has a flat, fan-shaped tree of dendrites that receives signals from many thousands of other nerve fibres. This is one human cell, traced from microscope images. Its axon, which would leave from the cell body, was not traced.',
  'cell/whole-cell':
    'This is a cell imaged with an electron microscope at a detail of 4 nanometres, with each kind of organelle picked out. The imaged block is 48 by 33 by 6 micrometres. One cell fills most of it; the corners of two neighbours, each with part of its nucleus, show at the ends. These are HeLa cells, a cancer cell line grown in laboratories since 1951, when the first cells were taken from Henrietta Lacks without her knowledge. They are not typical body cells, but their organelles are the kinds found in nearly all human cells. About 40,000 small vesicles are left out.',

  'molecule/hemoglobin':
    'Haemoglobin carries oxygen in red blood cells. It is built from four chains, two alpha and two beta, each holding a haem group with an iron atom at its centre where one oxygen molecule binds. As oxygen binds, the chains shift so that the remaining sites take it up more readily. That lets the protein load fully in the lungs and unload in the tissues. This structure is the form without oxygen.',
  'molecule/insulin':
    'Insulin is the hormone that tells cells to take up sugar from the blood. It is small: two short chains of 21 and 30 amino acids joined by sulfur bridges. It is made by beta cells in the islets of the pancreas. When it is missing, or the body stops responding to it, blood sugar rises; that is diabetes.',
  'molecule/collagen':
    'Collagen is the most abundant protein in the body and the main fibre of skin, tendon and bone. Three chains wind round each other into a stiff rope. Every third amino acid is glycine, the only one small enough to fit at the centre. This is a short lab-made stretch of the helix; a real collagen molecule is about 300 nanometres long, some thirty times this length.',
  'molecule/actin-myosin':
    'Muscles contract and cells move when myosin motors pull on filaments of actin. Here two myosin heads grip a short filament of five actin units. Each head spends one ATP per stroke, swinging to drag the filament a few nanometres. This myosin is the kind found in ordinary cells; the myosin of heart and skeletal muscle works the same way.',
  'molecule/rhodopsin':
    'Rhodopsin is the light detector of the rod cells in the retina, the cells used for seeing in dim light. Seven helices cross the cell membrane and cradle a molecule of retinal, made from vitamin A. When light strikes the retinal it straightens, forcing the protein to change shape and start the nerve signal. This structure is from a cow; the human protein is about 93 percent identical.',
  'molecule/atp-synthase':
    'ATP synthase makes ATP, the molecule cells spend for energy. It sits in the inner membrane of the mitochondrion and works as a rotary motor. Hydrogen ions flowing through the membrane part turn a ring, the ring turns a central shaft, and the shaft drives three sites in the head to make ATP. A human body makes roughly its own weight in ATP every day.',
  'molecule/dna':
    'DNA stores genetic information as a sequence of four bases. Two strands wind round each other in a double helix with the bases paired in the middle: A with T, and G with C. Because each strand fixes what the other must be, the molecule can be copied. This is a lab-made piece 12 base pairs long; the DNA in one human cell would stretch about two metres.',
  'molecule/nucleosome':
    'To fit inside the nucleus, DNA is wound round spools of protein. Each spool is eight histone proteins, two each of four kinds, with about 146 base pairs of DNA wrapped nearly twice round it. This unit is a nucleosome, and a human cell holds tens of millions of them. How tightly they pack helps decide which genes can be read.',
  'molecule/antibody':
    'Antibodies are made by B cells to mark invaders for destruction. The molecule is shaped like a Y, built from two heavy chains and two light chains. The tips of the two arms differ from one antibody to the next and bind one particular target; the stem tells immune cells what to do with it. This antibody, called b12, binds HIV.',
  'molecule/aquaporin':
    'Aquaporins are channels that let water cross cell membranes quickly. Four identical units sit together, each with its own narrow pore that passes water molecules in single file and keeps ions out. This is aquaporin-2 from the collecting ducts of the kidney, where the hormone vasopressin controls how many channels are in the membrane, and so how much water returns to the blood.',
  'molecule/albumin':
    'Albumin is the most abundant protein in blood plasma and is made by the liver. Its single heart-shaped chain holds water in the bloodstream, and it carries fatty acids, hormones and many drugs that would not otherwise dissolve.',
  'molecule/sodium-potassium-pump':
    'This pump sits in the membrane of almost every cell. For each ATP it spends, it moves three sodium ions out of the cell and two potassium ions in. The imbalance it builds up powers nerve signals and the uptake of nutrients, and keeps cells from swelling. It uses roughly a fifth of the body’s energy at rest, and more than that in the brain.',
  'molecule/surfactant-protein':
    'Surfactant protein D is part of the lung’s defences. It is found in the fluid lining the air sacs, where its heads recognise sugars on the surface of bacteria, viruses and fungi and clump them together for immune cells to clear. Shown here are three heads and the start of the stalk that joins them; the full molecule joins four such groups in a cross.',
  'molecule/keratin':
    'Keratin is the tough protein of the outer skin, hair and nails. Pairs of chains twist round each other into a coil, and thousands of these pack into filaments that give cells their strength. Shown here is one stretch of the rod from keratins 5 and 14, the pair made in the lowest layer of the epidermis.',
};

type Rule = [RegExp, string];

// Notes for parts, tried in order. The first list is for one view only.
const BY_VIEW: Record<string, Rule[]> = {
  'cell/red-blood-cell': [[/membrane/i, 'The membrane is braced underneath by a springy mesh of protein, so the cell can fold through narrow capillaries and spring back, again and again, for the four months it lasts.']],
  'cell/whole-cell': [
    [/membrane/i, 'A double layer of fat molecules about 5 nanometres thick that encloses the cell and controls what enters and leaves. It is drawn see-through here so the inside shows.'],
    [/nucleus/i, 'The nucleus holds the cell’s DNA, about two metres of it, and is where genes are copied into RNA. It is wrapped in a double membrane pierced by pores.'],
    [/mitochondria/i, 'Mitochondria make most of the cell’s ATP by burning fuel with oxygen. They carry their own small ring of DNA, inherited from the mother.'],
    [/reticulum/i, 'A network of membrane sheets and tubes joined to the envelope of the nucleus. Proteins bound for the membrane or for export are made on it, and most of the cell’s fats are made in it.'],
    [/golgi/i, 'A stack of flattened membrane sacs that finishes proteins arriving from the endoplasmic reticulum, adds sugars to them, and sorts them into packages for where they are needed.'],
    [/endosome/i, 'Membrane compartments that receive material the cell has taken in from outside and sort it. Some is sent back to the surface; the rest is passed on to be broken down.'],
    [/microtubule/i, 'Stiff hollow rods of the protein tubulin, 25 nanometres wide. They give the cell its shape, act as tracks for moving cargo, and form the spindle that pulls chromosomes apart when the cell divides.'],
  ],
  'cell/purkinje-neuron': [
    [/cell body/i, 'The cell body holds the nucleus and makes the proteins the rest of the cell needs. In a Purkinje cell it is about 30 micrometres across, large for a neuron.'],
    [/fine branches/i, 'The fine branches carry thousands of tiny spines, each a contact point with another nerve fibre. The spines are too small to show in this tracing.'],
    [/dendrite/i, 'A thick trunk rising from the cell body. It gathers the signals collected by its branches and carries them down to the cell body. Human Purkinje cells often have two such trunks, as this one does.'],
  ],
  'molecule/hemoglobin': [[/globin/i, 'One of the four chains of haemoglobin. It folds round a haem group and holds it in a pocket.']],
  'molecule/insulin': [
    [/^A chain/, 'The shorter of insulin’s two chains, 21 amino acids long.'],
    [/^B chain/, 'The longer of insulin’s two chains, 30 amino acids long. It carries most of the surface that binds the insulin receptor.'],
  ],
  'molecule/rhodopsin': [[/^rhodopsin/i, 'The protein part, called opsin: one chain that threads seven times through the membrane.']],
  'molecule/atp-synthase': [
    [/subunit (alpha|beta)\b/i, 'Part of the head. Three alpha and three beta units alternate in a ring, and ATP is made at the beta units.'],
    [/subunit (gamma|delta|epsilon)\b/i, 'Part of the central shaft, which turns inside the head and forces its three sites through the steps of making ATP.'],
    [/subunit C1\b/i, 'One of the eight units of the rotor ring in the membrane. Each carries one hydrogen ion per turn.'],
    [/inhibitor/i, 'A brake protein. It stops the motor running backwards and spending ATP when the cell is short of oxygen.'],
    [/^ATP synthase/i, 'Part of the side stalk or the membrane section. Together these hold the head still while the rotor turns inside it.'],
  ],
  'molecule/antibody': [
    [/heavy chain/i, 'One of the two long chains. It runs from the tip of an arm of the Y down through the stem.'],
    [/light chain/i, 'One of the two short chains. Each pairs with a heavy chain to form the binding tip of an arm.'],
  ],
  'molecule/sodium-potassium-pump': [
    [/alpha subunit/i, 'The working part. It binds the ions and ATP, and changes shape to carry the ions across the membrane.'],
    [/beta subunit/i, 'Helps the pump fold and reach the membrane, and steadies it there.'],
    [/gamma subunit/i, 'A small regulator that tunes how readily the pump binds sodium and potassium.'],
    [/sodium ion/i, 'A sodium ion held in the pump’s binding sites, on its way out of the cell.'],
  ],
  'molecule/surfactant-protein': [
    [/calcium/i, 'Calcium ions at the sugar-binding sites. The protein needs them to grip its targets.'],
    [/head/i, 'One of three identical chains. Each ends in a head that binds sugars with the help of calcium.'],
  ],
};

const GENERAL: Rule[] = [
  // molecules
  [/^ha?em\b|^heme\b/i, 'A flat ring with an iron atom at its centre. One oxygen molecule binds to the iron, and the iron is what makes blood red.'],
  [/^retinal/i, 'A light-absorbing molecule made from vitamin A. Light flips it from a bent form to a straight one, which switches rhodopsin on.'],
  [/^(ATP|ADP)\b/, 'ATP is the cell’s energy currency. Splitting off one of its three phosphates releases energy and leaves ADP.'],
  [/^ATP look-alike/, 'A stand-in for ATP that the protein cannot split, used to hold the structure still while it was measured.'],
  [/^sugar/i, 'Sugars attached to the protein after it is made. Many proteins on the cell surface or in the blood carry them.'],
  [/palmitic|myristic/i, 'A fatty acid attached to the protein, which anchors that part of it to the membrane.'],
  [/lipid|cardiolipin|cholesterol/i, 'A fat molecule from the surrounding membrane that stayed bound to the protein when it was purified.'],
  [/magnesium ion/i, 'A magnesium ion, which holds ATP or ADP in place where it binds.'],
  [/ ion\b/i, 'A metal ion bound to the molecule.'],
  [/^collagen strand/i, 'One of the three chains of the triple helix.'],
  [/^actin/i, 'One unit of an actin filament. Units stack in a twisted double row, and each holds a molecule of ADP.'],
  [/^myosin/i, 'The head of a myosin molecule: the part that grips actin and turns the energy of ATP into movement.'],
  [/^DNA strand/, 'One of the two strands. Its bases pair with those of the other strand.'],
  [/^histone/i, 'A histone, one of the eight proteins in the spool that DNA winds round. Its loose tail carries chemical marks that help switch genes on and off.'],
  [/^aquaporin/i, 'One of four identical units, each with its own water pore.'],
  [/^serum albumin/i, 'The single chain of albumin, 585 amino acids folded into three similar sections.'],
  [/^keratin/i, 'One chain of the pair. The two wind round each other along their whole length.'],

  // cell types on the tissue plates
  [/podocyte/i, 'Podocytes wrap the filtering capillaries with long interlocking feet. The slits between the feet are the last layer of the kidney’s filter.'],
  [/mesangial/i, 'Mesangial cells hold the loops of filtering capillaries together and clear away debris that sticks in the filter.'],
  [/macula densa/i, 'These cells taste the salt in the fluid passing through the tubule and signal the filter to speed up or slow down.'],
  [/juxtaglomerular/i, 'These cells release renin, a signal that raises blood pressure when the kidney senses it is too low.'],
  [/parietal epithelial/i, 'Flat cells that line the cup round the filter and catch the fluid it produces.'],
  [/principal cell/i, 'Principal cells take water and sodium back from the urine. Hormones control how much, by adding or removing channels such as aquaporin-2.'],
  [/intercalated cell of salivary|intercalated duct/i, 'Cells lining the smallest ducts, which carry the secretion away from the cells that made it.'],
  [/intercalated cell/i, 'Intercalated cells release acid or bicarbonate into the urine to keep the acidity of the blood steady.'],
  [/proximal (convoluted|straight) tubule|proximal tubule/i, 'The first stretch of the tubule. It takes back about two thirds of the filtered water and salt, and nearly all of the sugar.'],
  [/descending thin limb|descending limb/i, 'The downward arm of the loop of Henle. Water leaves here, so the fluid grows more concentrated.'],
  [/ascending limb/i, 'The upward arm of the loop of Henle. Salt is pumped out here but water cannot follow, which builds the salty surroundings that let the kidney concentrate urine.'],
  [/distal convoluted tubule/i, 'A short stretch after the loop of Henle where the amounts of sodium, calcium and other salts in the urine are fine-tuned.'],
  [/connecting tubule/i, 'The link between a nephron and a collecting duct.'],
  [/collecting duct/i, 'Collecting ducts gather urine from many nephrons and take back a last, adjustable share of water.'],
  [/renal corpuscle/i, 'The filter at the start of each nephron: a knot of capillaries inside a cup that catches the filtered fluid.'],
  [/hepatocyte/i, 'Hepatocytes are the main cells of the liver. They store sugar, make bile and blood proteins such as albumin, and break down toxins and drugs.'],
  [/kupffer/i, 'Kupffer cells are the liver’s resident macrophages. They sit in the sinusoids and remove bacteria and worn-out blood cells from blood arriving from the gut.'],
  [/stellate/i, 'Stellate cells store vitamin A. After injury they switch to making scar tissue.'],
  [/sinusoid/i, 'The lining of the liver’s wide capillaries. It is full of holes, so blood plasma reaches the hepatocytes directly.'],
  [/oval stem cell|progenitor/i, 'Reserve cells near the bile ducts that can become new liver cells or duct cells after damage.'],
  [/type 1 cell|type i pneumocyte/i, 'Type 1 cells are very thin and flat and cover most of the air sac. Oxygen and carbon dioxide cross through them.'],
  [/type 2 cell|type ii pneumocyte/i, 'Type 2 cells make surfactant, which stops the air sacs collapsing, and can divide to replace damaged type 1 cells.'],
  [/pancreatic a cell/i, 'Alpha cells release glucagon, which tells the liver to release sugar when blood sugar falls.'],
  [/type b pancreatic|pancreatic b cell/i, 'Beta cells release insulin when blood sugar rises. They make up most of an islet.'],
  [/pancreatic d cell/i, 'Delta cells release somatostatin, which restrains both the alpha and the beta cells.'],
  [/pancreatic pp cell/i, 'PP cells release pancreatic polypeptide, which helps regulate appetite and the pancreas’s own secretions.'],
  [/centro-acinar/i, 'Cells at the start of the duct, inside the cluster of acinar cells. They add bicarbonate-rich fluid.'],
  [/acinar/i, 'Acinar cells make and release the gland’s secretion: digestive enzymes in the pancreas, saliva in the salivary glands.'],
  [/goblet/i, 'Goblet cells make mucus, which protects the lining and lets its contents slide along.'],
  [/enterocyte/i, 'Enterocytes are the absorbing cells of the gut lining. Their surface is covered in tiny projections that enlarge it further.'],
  [/tuft cell/i, 'Tuft cells sense chemicals at the surface, including signs of parasites, and alert the immune system.'],
  [/neuroendocrine|endocrine cell/i, 'Hormone-releasing cells scattered through the lining. They sense what is in the organ and signal to nerves and to other cells.'],
  [/crypt stem cell|stem cell/i, 'Stem cells divide to replace the cells around them, which wear out quickly.'],
  [/mucus secreting/i, 'These cells make the mucus that traps dust and microbes on the airway surface.'],
  [/serous secreting/i, 'These cells release a watery fluid that carries proteins able to kill microbes.'],
  [/multiciliated/i, 'Cells topped with beating hairs called cilia, which sweep mucus along.'],
  [/myoepithelial/i, 'Muscle-like cells wrapped round a gland. They contract to squeeze its secretion out.'],
  [/striated cell/i, 'Cells of the larger ducts. They take sodium back from the saliva and add potassium and bicarbonate.'],
  [/ionocyte/i, 'Ionocytes move salts in and out of the fluid in the duct, setting its final composition.'],
  [/luminal cell/i, 'Luminal cells line the inside of the gland and release its fluid.'],
  [/basal cell of prostate/i, 'Basal cells sit beneath the luminal cells and renew the lining.'],
  [/^basal cell/i, 'The lowest layer of the epidermis. These cells divide to supply all the layers above.'],
  [/spinous/i, 'Cells in the middle layers of the epidermis, tied tightly to one another and filling with keratin.'],
  [/keratinocyte/i, 'Keratinocytes are the main cells of the epidermis. They fill with keratin as they move toward the surface.'],
  [/melanocyte/i, 'Melanocytes make the pigment melanin and pass it to neighbouring cells, colouring skin and hair and shielding them from sunlight.'],
  [/merkel/i, 'Merkel cells sense light touch and fine texture. They are joined to nerve endings.'],
  [/langerhans/i, 'Langerhans cells are immune sentinels in the epidermis. They capture foreign material and carry it to lymph nodes.'],
  [/sebocyte/i, 'Sebocytes fill with oil and then break apart, releasing it as sebum to coat hair and skin.'],
  [/arrector/i, 'A tiny muscle attached to the follicle. When it contracts the hair stands up, making a goose bump.'],
  [/cortex of hair/i, 'The thick middle layer of the hair shaft, packed with keratin and pigment.'],
  [/cuticle of hair/i, 'The outer layer of the hair shaft: overlapping flat cells, like roof tiles.'],
  [/hair medulla/i, 'The soft core of the hair shaft, present in thicker hairs.'],
  [/germinal matrix/i, 'Fast-dividing cells at the base of the follicle. They produce the hair shaft.'],
  [/root sheath/i, 'A layer of the follicle wall. The sheaths shape and guide the growing hair.'],
  [/adipocyte/i, 'Fat cells. Each is filled almost entirely by one droplet of stored fat.'],
  [/thymic epithelial/i, 'Thymic epithelial cells test developing T cells, keeping those that can recognise the body’s marker molecules and removing those that react against the body.'],
  [/thymocyte/i, 'A developing T cell, part-way through its training in the thymus.'],
  [/helper t cell/i, 'Helper T cells direct other immune cells, telling B cells to make antibodies and macrophages to attack.'],
  [/\bt cell/i, 'T cells recognise infected or abnormal cells. Some kill them directly; others direct the rest of the immune response.'],
  [/plasma cell|plasmablast/i, 'Plasma cells are B cells that have matured into antibody factories. One can release thousands of antibody molecules a second.'],
  [/germinal center/i, 'A germinal centre is where B cells that have met their target multiply and improve the fit of their antibodies.'],
  [/b cell/i, 'B cells carry antibodies on their surface. When one meets its target it multiplies and matures into cells that release antibodies.'],
  [/dendritic/i, 'Dendritic cells capture foreign material and show pieces of it to T cells, which starts an immune response.'],
  [/macrophage/i, 'Macrophages engulf and digest microbes, debris and worn-out cells.'],
  [/monocyte/i, 'Monocytes circulate in the blood and can settle in tissues, where they become macrophages.'],
  [/neutrophil/i, 'Neutrophils are the most common white blood cells and the first to arrive at an infection, where they engulf bacteria.'],
  [/eosinophil/i, 'Eosinophils are white blood cells that fight parasites and take part in allergic reactions.'],
  [/mast cell/i, 'Mast cells release histamine and other signals when they detect a threat, causing swelling and, in allergy, itching.'],
  [/leukocyte/i, 'A white blood cell: one of the cells of the immune system.'],
  [/myofibroblast/i, 'Myofibroblasts both make connective tissue fibres and contract. They help shape tissue and close wounds.'],
  [/fibroblast/i, 'Fibroblasts make collagen and the other fibres of connective tissue.'],
  [/pericyte/i, 'Pericytes wrap round capillaries, steadying them and helping to control blood flow.'],
  [/smooth muscle/i, 'Smooth muscle contracts slowly and without conscious control. In vessel walls it sets how wide the vessel is.'],
  [/endothelial/i, 'Endothelial cells form the thin inner lining of blood vessels.'],
  [/epithelial/i, 'Epithelial cells form the sheets that line surfaces and ducts.'],
  [/stromal|reticular cell/i, 'Supporting cells that build the framework the other cells sit in.'],
];

/**
 * A sentence or two about one part of a deep view, or null when there is
 * nothing specific to say. `view` is "<kind>/<id>".
 */
export function deepNote(view: string, name: string): string | null {
  for (const [re, text] of BY_VIEW[view] ?? []) if (re.test(name)) return text;
  for (const [re, text] of GENERAL) if (re.test(name)) return text;
  return null;
}
