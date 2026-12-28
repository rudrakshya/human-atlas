# Human Atlas

A 3D atlas of the human body that runs in the browser. Turn the model, switch
body systems on and off, click a part to name it, search by name, open an organ
on its own and cut into it, and switch between a male and a female body. Below
the organ there are three more levels: 20 tissue drawings, 3 cells and 14
molecules, linked to each other and to the organs they belong to.

Three journeys show what happens, one step at a time: what happens when you eat
(12 steps), one breath of air (8) and one trip of blood (10). In each step the
camera goes to the place, the organs at work light up and move, the food, air
or red blood cell travels along a line measured from the organs' own shapes,
and a short text explains it at two reading levels: Simple (about age 8 to 10)
and More detail. A journey can play by itself, be read aloud in the browser's
own voice, open a tissue, cell or molecule and come back, and it ends with four
or five questions. Both bodies have all three. The blood goes out to a leg in the
male body and to a kidney in the female one.

**Open it: <https://atlas.rudrakshyabarman.com/>**

## Run it

```bash
npm install
npm run dev
```

`npm run build` writes a static site to `dist/`. There is no backend.
Every push to `main` runs the tests, builds the site and publishes it to
GitHub Pages (`.github/workflows/deploy.yml`). The built site uses relative
addresses, so it also works from any other folder on a static host.
`npm test` runs the pipeline's unit tests.

## Moving around

| | Trackpad | Mouse | Touch screen |
|---|---|---|---|
| Turn | drag | drag | one finger |
| Move | two-finger slide, or Shift-drag | right-drag, or Shift-drag | two fingers |
| Zoom | pinch, or Cmd-slide | wheel | pinch |
| Zoom to a spot | double-click | double-click | double-tap |
| Name a part | click | click | tap |
| See all of it again | `0` or the button | `0` or the button | the button |

Arrow keys turn the model, Shift with arrow keys moves it, `+` and `-` zoom, and
`/` goes to the search box. Tissue drawings are flat, so there a drag moves
them. Browsers do not say whether a scroll came from a wheel or a trackpad;
`src/gestures.ts` works it out from the numbers. An Apple Magic Mouse looks like
a trackpad, so sliding on it moves the model; hold Cmd to zoom.

## Links

| Link | Opens |
|---|---|
| `#FMA7205` | A part of the male body |
| `#organ/heart` | An organ view; add `/FMA9291` to select a part in it |
| `#tissue/kidney-filter` | A tissue drawing; add `/Podocyte` to select a cell type |
| `#cell/whole-cell` | A cell; add a part id to select it |
| `#molecule/hemoglobin` | A molecule; add `/c1` to select a chain |
| `#journey/eating/5` | A step of a journey: `eating`, `breathing` or `blood`. One past the last step opens the questions. `#female/journey/eating/5` is the same step on the female body |
| `#female` | The female body; the same forms follow, as in `#female/organ/brain` |

## How it is put together

| Path | What it does |
|---|---|
| `src/atlas.ts` | The Three.js scene: loading, materials, picking, camera, cutaway, and "specimens" (an organ, a cell or a molecule shown on its own) |
| `src/gestures.ts` | What a scroll or a pinch means, and the sums behind zooming and moving; no page access, so it is tested alone |
| `src/molecule.ts` | Draws a molecule from its atom positions, as spheres or as backbone tubes |
| `src/plate.ts` | The flat tissue drawings: pan, zoom, and picking a cell type |
| `src/journey.ts` | Plays a journey: steps, the marker and how it changes, the meter, Play, read aloud, the questions |
| `src/motion.ts` | How organs move in a journey: a hinge (jaw, epiglottis), a swell (diaphragm, lungs, heart) and a squeeze that travels along a tube (food pipe, stomach, intestines) |
| `src/sheet.ts` | The panels that slide up from the bottom of a phone screen, by drag, tap or key |
| `src/main.ts` | The page around it: body switch, systems list, view panel, search, part card, links |
| `src/content/organ-text.ts` | The written descriptions of organs and well-known parts |
| `src/content/deep-text.ts` | The written descriptions of tissues, cells, molecules and their parts |
| `src/tones.ts` | Colour for each tissue type |
| `pipeline/build-assets.mjs` | Builds each body into `public/atlas/<body>/` |
| `pipeline/sources/` | One reader per dataset; each returns named parts with meshes |
| `pipeline/organs.mjs` | Which parts make up each organ view, and how they are grouped |
| `pipeline/align.mjs` | Fits one dataset onto another (rotation, scale, shift), and bends a limb at its joints to follow a skin |
| `pipeline/pose-limbs.mjs` | The joints of the female arm and foot, and the checks a posed limb must pass |
| `pipeline/seat-eyes.mjs` | Moves the female eyes into the scanned skull's sockets |
| `pipeline/trace-female.py` | Traces organs and muscles from the female CT scan. Run by hand, not by the build |
| `pipeline/sources/scan-female.mjs` | Checks the traced parts, names them and places those that pass |
| `pipeline/deep.mjs` | Which tissues, cells and molecules exist, how they link, and how each is built |
| `pipeline/fetch-deep.mjs` | Downloads the raw data for those three levels |
| `pipeline/journeys/` | One file per journey: its steps, both texts, the source pages each step rests on, questions, which parts light up, where the marker goes and what moves |
| `pipeline/journeys/female/` | The same journeys told on the female body: her routes, parts and movements, and the sentences that differ. All other words come from the files above |
| `pipeline/journeys/sources.mjs` | The public-domain pages the journeys' facts were checked against: publisher, title and address |
| `pipeline/journeys.mjs` | Builds each journey: checks the definition, finds its parts by name, measures the routes and writes the scene |
| `pipeline/centreline.mjs` | Finds the line down the middle of a tube or a bag from its mesh |
| `pipeline/lib/mesh.mjs` | Reading, welding, simplifying and writing meshes |
| `public/atlas/<body>/` | One compressed GLB per body system, one full-detail GLB per organ, `manifest.json` |
| `public/atlas/deep/` | Tissue drawings, cell meshes, molecule files and their catalogue, `index.json`; shared by both bodies |
| `public/atlas/<body>/journeys/` | One GLB (the journey's parts at full detail) and one JSON (steps, routes, movements) per journey |

An organ view loads that organ's own file, which holds its meshes at full
source detail; the whole-body files are simplified.

## Rebuilding the meshes

`public/atlas/` is already built, so this is only needed to change the pipeline.
`npm run assets` builds every body whose raw data is present, and the deeper
levels; `npm run assets male`, `female` or `deep` builds one. `npm run assets
journeys` rebuilds only the journeys, and `journeys:male` or `journeys:female`
those of one body. For each
stretch of a route the build prints its length and how much of the line lies
inside its part.

**Male body**

1. Download from <https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/>
   into `data/raw/`: `isa_BP3D_4.0_obj_99.zip` and the six `isa_*.txt` and
   `partof_*.txt` tables. Unzip the meshes into `data/raw/obj/`.
2. Download from `…/bodyparts3d/20110915/` into `data/raw/v3/`:
   `BodyParts3D_3.0_obj_99.zip`, `parts_list_e.txt`, `composite_parts.txt` and
   `conventional_part_of.txt`. Unzip the meshes into `data/raw/v3/obj/`.

Release 4.0 has no lung tissue, facial muscles or several trunk muscles, so
those 93 parts come from release 3.0.

**Female body**

1. Download
   <https://cdn.humanatlas.io/digital-objects/ref-organ/united-female/v1.5/assets/3d-vh-f-united.glb>
   (211 MB) into `data/raw/hra/`.
   Then download the parts HuBMAP published later into `data/raw/hra/extra/`,
   from `https://cdn.humanatlas.io/digital-objects/ref-organ/`:
   `mouth-female/v1.0/assets/3d-vh-f-mouth.glb`,
   `intervertebral-disk-female/v1.0/assets/3d-vh-f-intervertebral-disk.glb`,
   `omentum-female/v1.0/assets/3d-vh-f-omentum.glb`,
   `palatine-tonsil-female-left/v1.2/assets/3d-vh-f-palatine-tonsil-l.glb` and
   `palatine-tonsil-female-right/v1.2/assets/3d-vh-f-palatine-tonsil-r.glb`
   (160 MB in all). HuBMAP's newer united files (v1.10) hold these parts too,
   but drop the lower hip bones, so v1.5 stays the base.
2. Optional, for the skull, ribs, arm and foot bones: from the Hugging Face
   dataset `BoneHub/visible-human-3d-models`, download the folders under
   `visible_human_3d_models/CT/Mesh/02_Female/` into `data/raw/bonehub/`
   (`SKULL`, `THORAX`, `SPINAL_COLUMN`, and so on).
3. Optional, for leg muscles: the University of Denver set, "3D Models of the
   Visible Human Female". Its own site only allows downloads from a browser.
   The same files are mirrored in the GitHub repository
   `ingvilddevold/muscle-growth` under `data/VHF_surfaces/`; put the `Left` and
   `Right` folders in `data/raw/denver/`.

4. Optional, for the rib cartilages, deep back muscles, stomach and chewing
   muscles (needs step 2): from the same Hugging Face dataset, download
   `CT/Image/02_Female.nii.gz` (501 MB) into `data/raw/bonehub-ct/`, then follow
   the steps at the top of `pipeline/trace-female.py`. It needs Python 3.12 and
   about 1.6 GB of TotalSegmentator models, and writes to `data/raw/trace/`.

The sets in steps 2 and 3 are scans of the same donor, in the scan's own position.
The build fits each onto the HuBMAP bones and prints the gap it measured. A
bone or muscle that ends up more than 5 mm off, or outside the skin, is not
placed in the body. Arms and feet are turned at their joints first; a limb is
left out if less than 95% of it then lies under the skin, if a joint opened by
more than 5 mm, or if a finger ends more than 3 cm from its fingertip.

**Tissues, cells and molecules**

```bash
node pipeline/fetch-deep.mjs
```

```bash
npm run assets deep
```

The first command downloads about 115 MB into `data/raw/` and keeps files it
already has. Name a level (`molecules`, `tissues`, `neuron`, `cell`) to fetch
only that one. The red blood cell needs no download: it is computed from a
published equation.

## Known gaps

- Male body: no thyroid gland, spinal cord, lymph nodes or nerves beyond the
  head, because the source data has none.
- The two bends of the female colon (the hepatic and splenic flexures) are not
  parts of their own. In HuBMAP's file each is a second copy, about 0.2 mm off,
  of the ends of the colon parts it joins, and the two showed through each other.
  The colon is whole without them.
- Female body: no food pipe, and no muscles above the hips other than deep ones
  in the back. No open data was found for the arm, hand, foot and face muscles.
- Four sets of parts were traced by software (TotalSegmentator) from the
  donor's CT scan, and nobody medical has checked them. As a test, bones traced
  the same way came out 0.4 to 2.5 mm from the published ones, and the liver and
  spleen 3.9 mm from HuBMAP's. The kidneys missed the 5 mm limit against
  HuBMAP's outer capsule (6.2 and 5.3 mm) but not against the cortex inside it
  (4.7 and 4.3 mm).
  - In the body: the rib cartilages, which meet ribs 1 to 10 within 2.5 mm but
    run up to 12 mm into HuBMAP's lungs; the deep back muscles, which stop at the
    base of the neck; and the quadratus lumborum, the right one of which runs
    7 mm into the hip muscle beside it.
  - In their own views only: the stomach, because about half of the crossing part
    of HuBMAP's large bowel lies on it, and the chewing muscles, because two on
    the right come through HuBMAP's skin by up to 5 mm.
  - Traced but left out: the food pipe (broken in the chest, and short of both the
    throat and the stomach), the thyroid gland (uneven, with straight cut edges),
    the chest, belly, side and large neck muscles (cut off by the tracing or
    outside HuBMAP's skin), and the small neck muscles (nothing to test them against).
- Its arm, hand and foot bones were scanned in another pose from the HuBMAP
  skin, so the build turns them at their joints until they follow it. Bones are
  only turned and moved, never bent or stretched. HuBMAP has no such bones to
  compare with, so the skin is the only guide: 96% and 98% of the arms and 98%
  and 96% of the feet lie under it. The rest sticks out, mostly a wrist bone
  and the tips of two or three toes, by up to about 6 mm. No joint opened by
  more than 3 mm. The set gives each finger as one piece; it was cut at its
  joints so that curled fingers could be straightened. The fingers still end
  1 to 2 cm short of the skin's fingertips. The scan cut off the right elbow,
  so there is a gap of several centimetres there.
- HuBMAP's brain comes from another donor and was centred in the head, not in
  this skull. As published, 4% of its surface would lie outside the bone, by up
  to 6 mm. It was made 3% smaller and moved 4.7 mm (sideways, down and forward).
  Less than 0.1% of its surface still shows through: a small patch near the top
  and two under the base beside the neck.
- HuBMAP's eyes match the face modelled on its skin. This skull's sockets are
  lower and closer together, and the eyeballs cut about 10 mm into the rim. The
  build moves them 14 to 15 mm into the sockets, 4 mm clear of bone. The muscles,
  vessels and nerves behind them were bent slightly to follow; 11 to 15% of the
  muscles' surface still touches bone. The eyes no longer line up with the
  eyelids on the skin.
- The leg muscles were re-posed to follow HuBMAP's straightened legs, which
  bends them slightly from their scanned shape.
- Organ views differ between the bodies because the data does: the male body
  has no kidney interior, the female skull is two pieces.
- Tissue is flat. The plates are HuBMAP's drawings, not scans. Seven of the 27
  were left out: the very large gum drawing, the placenta, and five kidney
  tubule segments. On three plates (intestine villus, both spleen plates) some
  cell types have no outline in the source and cannot be picked.
- The whole cell is a HeLa cell, a cancer cell line grown in the lab, not a
  typical body cell. The data is a block 48 by 33 by 6 micrometres that also
  holds the corners of two neighbouring cells. About 40,000 small vesicles are
  left out, and the meshes are simplified.
- Molecules are single measured structures. Rhodopsin is from a cow, because no
  human structure was used; collagen and DNA are short lab-made pieces. Each
  view says which.
- The female journeys tell the same steps with what her data has.
  - Blood goes to a kidney and back, because she has no leg vessels. The sources
    do not say how much oxygen a kidney takes, so the meter shows only that it is less.
  - Breathing: no diaphragm, nose cartilage, vocal folds or throat muscles. Only
    the lungs move, and the steps say so.
  - Eating: her food pipe was traced from the CT scan in two pieces, with about 7 mm
    missing between them and 7 to 8 mm at each end. It is shown in this journey
    only, with the gaps dotted. No throat muscles and no sphincters at the way
    out. Her stomach is drawn among the other organs here, so it overlaps the
    large bowel, which was drawn separately.
  - Her tubes and heart rooms are modelled as hollow walls. Their lines run through
    the middle of the wall's rings, and count as measured only where wall lies
    all round: in at least 70% of 26 directions, for 90% of the line. An open
    mouth is left out of that count.
- In a journey the shapes are the model's, but the movement is drawn, not
  recorded: how far and how each organ moves is an illustration of what the
  sources describe. Heart valves and ribs do not move. Digestion is played in
  minutes, far faster than in life; the sources used give no times for it, so
  the steps give none. Breathing (15 breaths a minute) and the heartbeat (one
  every 0.8 seconds) play at a real resting pace; how long each part of a
  heartbeat lasts is drawn.
- A journey's line is dotted where the model has no part to measure: the
  hollow inside of the nose and throat, the finest blood vessels in the lung,
  the muscle and the kidney, the gaps between neighbouring parts, and in the
  male body the very end of the gut. The male model also has no parotid saliva glands, no wisdom teeth (it
  has 28 teeth), no lymph route for fat, and no separate part for the caecum or
  the sigmoid colon; the text names these but they cannot be lit up. The left
  main bronchus is in four pieces up to 15 mm apart.
- What travels along the line is drawn far bigger than it is. Vessels carrying
  blood low in oxygen are coloured blue only to tell them apart; the journey
  says human blood is red. The red blood cell is drawn bright red with its
  oxygen, which is sourced, and a darker red without, which is this project's
  own choice: the sources used do not describe that shade.
- Journey facts were checked, sentence by sentence, against public-domain
  pages of United States government bodies (listed under Credits), and every
  step links to the pages it rests on. A sentence those pages do not support
  was cut or reworded, so some familiar figures are missing: how long food
  stays in the stomach and the intestines, the surface of the lungs, the size
  of a red blood cell, the gases in the air you breathe out. Two figures are
  this project's own sums from sourced numbers and are marked as such: "a trip
  of blood takes about a minute" and "75 beats a minute". One source page says
  the atria and ventricles "contract at the same time", meaning the two sides
  of the heart; the order shown (top rooms, then bottom rooms) follows another.
- An earlier draft of the journeys was checked against a textbook, OpenStax
  *Anatomy and Physiology 2e*. That book is licensed CC BY-NC-SA 4.0 and asks
  not to be used with AI systems without permission, so it is no longer a
  source: every fact kept has been re-checked against the pages under Credits,
  and what could not be found there was removed.
- Read aloud uses whatever voices the browser has, so it sounds different on
  each device and is missing on some.
- Parts are sorted into systems by rules over their names. Most are right;
  some borderline cases (muscles of the tongue, for instance) are a judgement call.
- **The descriptions of organs, tissues, cells, molecules and their parts, and
  the steps of the journeys, were written for this project and have not been
  reviewed by a medical professional or a teacher.** This is a learning aid,
  not a medical source.

## Licence

The code and the text written for this project (the descriptions and the
journeys) are under the MIT licence: see [LICENSE](LICENSE).

The data in `public/atlas/` is not. It was made from other people's open
datasets and stays under their licences, which are CC BY 4.0, or public domain
for the molecules: see [public/atlas/LICENSE.md](public/atlas/LICENSE.md) and
the credits below. If you reuse those files, credit the sources and say the
files were changed. Three.js, three-mesh-bvh and the typefaces come from npm under their own
licences.

## Credit

BodyParts3D, © The Database Center for Life Science licensed under CC
Attribution 4.0 International. Meshes were simplified, merged and re-oriented.

HuBMAP Human Reference Atlas, 3D Reference Object Library, Visible Human Female
United v1.5, with the later single-organ files for the mouth, the discs of the
spine, the greater omentum and the palatine tonsils, CC BY 4.0, built from the U.S. National Library of Medicine's
Visible Human Project. Brain regions follow the Allen Human Reference Atlas.
Meshes were simplified, renamed from their file names and regrouped.

Bones, when present: BoneHub, Visible-Human-3d-Models (Alavi and Asseln, 2026),
doi:10.57967/hf/10464, CC BY 4.0. Meshes were simplified and aligned, and the
arm, hand and foot bones were turned at their joints.

Rib cartilages, deep back muscles, stomach and chewing muscles, when present:
traced by software from the donor's CT scan and not checked by a medical
professional. The scan is the one published by BoneHub (above), CC BY 4.0. It was
traced with TotalSegmentator 2.18.0, Apache 2.0: Wasserthal and colleagues,
"TotalSegmentator: Robust Segmentation of 104 Anatomic Structures in CT Images",
Radiology: Artificial Intelligence 5(5), e230024 (2023), doi:10.1148/ryai.230024.
Meshes were simplified and aligned.

Leg muscles, when present: 3D Models of the Visible Human Female, Center for
Orthopaedic Biomechanics, University of Denver, CC BY 4.0. Andreassen and
colleagues, "Three Dimensional Lower Extremity Musculoskeletal Geometry of the
Visible Human Female and Male", Scientific Data 10, 34 (2023),
doi:10.1038/s41597-022-01905-2. Meshes were simplified, aligned and re-posed.

Tissue drawings: HuBMAP Human Reference Atlas, 2D Functional Tissue Unit
illustrations, CC BY 4.0. Each drawing was split into a picture and a layer of
cell outlines, and stripped of scripts and outside links.

Whole cell: Janelia OpenOrganelle, dataset `jrc_hela-2`, CC BY 4.0. Heinrich
and colleagues, "Whole-cell organelle segmentation in volume electron
microscopy", Nature 599, 141 (2021). Meshes were simplified.

Neuron: Busch, human Purkinje cell reconstructions, Zenodo record 15066697,
CC BY 4.0. The tracing was turned into tubes.

Red blood cell: computed from the shape equation of Evans and Fung,
Microvascular Research 4, 335 (1972).

Molecules: RCSB Protein Data Bank; coordinates are in the public domain (CC0).
Each view names its entry.

Journey facts were checked against the pages below, read on 24 December 2026
(the kidney pages on 28 December).
All are published by bodies of the United States government, which say their
text is in the public domain or free of copyright. They are used as sources of
facts and figures only: the wording, the comparisons and the drawings of
movement are this project's own, and none of their text or pictures is copied.
The full list, with addresses, is in `pipeline/journeys/sources.mjs`.

- SEER Training Modules, U.S. National Institutes of Health, National Cancer
  Institute, <https://training.seer.cancer.gov>: Introduction to the Digestive
  System, UGI Tract Anatomy, Anatomy (colorectal module), Introduction to the
  Respiratory System, Anatomy (lung module), Introduction to the
  Cardiovascular System.
- National Institute of Diabetes and Digestive and Kidney Diseases, National
  Institutes of Health: Your Digestive System & How it Works; Symptoms &
  Causes of Gas in the Digestive Tract; Your Kidneys & How They Work.
- National Heart, Lung, and Blood Institute, National Institutes of Health,
  U.S. Department of Health and Human Services: How the Lungs Work; How the
  Heart Works; Hemolytic Anemia; World Blood Donor Day (news, 2021).
- National Institute of Dental and Craniofacial Research: Saliva & Salivary
  Gland Disorders, <https://www.nidcr.nih.gov/health-info/saliva-salivary-gland-disorders>.
- National Institute on Deafness and Other Communication Disorders: Taking
  Care of Your Voice.
- National Institute of General Medical Sciences: Roses Are Red and So Is . . .
  Blood? (Biomedical Beat, 2019; archived).
- Source: MedlinePlus, National Library of Medicine: the health topic
  summaries Carbohydrates, Dietary Proteins, Dietary Fats and Blood, and the
  MedlinePlus Genetics pages HBB gene and HBA2 gene.
- U.S. Food and Drug Administration: Pulse Oximeter Basics.
- National Oceanic and Atmospheric Administration, JetStream: The Atmosphere.

Two of these state no reuse terms on the site itself. The SEER modules are a
National Cancer Institute product, and the institute's policy is that the text
of its products is free of copyright. The NOAA page gives none; the National
Weather Service, which wrote JetStream, says its web information is in the
public domain unless noted. Only two numbers are taken from it.

Drawn with Three.js and three-mesh-bvh (both MIT). Typefaces: Cormorant Garamond and Atkinson
Hyperlegible Next (SIL Open Font License).
