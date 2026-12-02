import type { SemanticContentPayload } from '@kaiwu/core-contracts';

export function auroraNarrative(payload?: SemanticContentPayload) {
  function copy(key: string, fallback: string) {
    const value = payload?.narrativeAtoms[key];
    return typeof value === 'string' && value.trim() ? value : fallback;
  }
  return {
    title: copy('df.narrative.hero_title', 'Build the AI Frontier'),
    summary: copy('df.narrative.thesis_summary', 'We back founders bringing intelligence into the physical world, from open models to new medicines.'),
  };
}

export const SECTORS = {
  all: 'All', foundation: 'Foundation', compute: 'Compute', 'physical-ai': 'Physical AI', 'bio-science': 'Bio & Science',
} as const;
export type Sector = keyof typeof SECTORS;
export interface FieldNote {
  title: string;
  label: string;
  body: string;
}
interface Company extends FieldNote {
  id: string;
  sectors: Exclude<Sector, 'all'>[];
  caption: string;
}
export const COMPANIES: readonly Company[] = [
  { id: 'zyphra', title: 'Zyphra', label: 'Foundation models & infrastructure', sectors: ['foundation', 'compute'],
    caption: 'Full stack for open superintelligence',
    body: 'Zyphra works across model architecture, training, and inference. Its ZAYA models and cloud platform let the team tune model behaviour and serving cost around the same long-context workloads.' },
  { id: 'dwave', title: 'D-Wave', label: 'Quantum computing · NYSE QBTS', sectors: ['compute'],
    caption: 'Quantum computing realized',
    body: 'D-Wave pairs quantum annealing systems with hybrid solvers. Teams can compare results against classical approaches on real scheduling and routing problems.' },
  { id: 'vivodyne', title: 'Vivodyne', label: 'Human tissue models', sectors: ['bio-science', 'physical-ai'],
    caption: 'Drug discovery in human tissue',
    body: 'Engineered tissue, microfluidic plates, and robotics give researchers consistent measurements of human tissue responses before clinical studies.' },
  { id: 'locus', title: 'Locus Robotics', label: 'Warehouse automation', sectors: ['physical-ai'],
    caption: 'Robotics that work with warehouse teams',
    body: 'Autonomous mobile robots move orders alongside people. Fleet software coordinates that work with the changing order profiles of an operating warehouse.' },
  { id: 'mythic', title: 'Mythic', label: 'Analog compute-in-memory', sectors: ['compute'],
    caption: 'Efficient inference at the edge',
    body: 'Keeping computation close to the weights reduces the energy cost of moving data. Mythic uses analog compute-in-memory to run inference in tightly constrained devices.' },
  { id: 'mueon', title: 'Mueon', label: 'Semiconductor architecture', sectors: ['compute'],
    caption: 'A modular architecture for AI',
    body: 'Mueon’s Cubelets bring compute, memory, networking and cooling into a modular architecture. The design treats power delivery and cooling as part of the same system as the chip package.' },
  { id: 'antaris', title: 'Antaris', label: 'Space mission software', sectors: ['physical-ai'],
    caption: 'Software-defined satellite missions',
    body: 'Antaris connects mission design, digital twins and operations. Software developers, hardware teams and satellite operators can test their decisions against the same mission model.' },
  { id: 'variational', title: 'Variational AI', label: 'Life sciences foundation models', sectors: ['foundation', 'bio-science'],
    caption: 'Generative design for small molecules',
    body: 'Enki generates small-molecule candidates for a specified set of desired properties. Medicinal chemists can explore the trade-offs before selecting compounds to synthesize.' },
];

export const PRINCIPLES = [
  { id: 'first', title: 'Principles over playbooks', bearing: 'North', body: 'Start with the physical, economic, or mathematical constraint. Work outward to the first customer and the experiment that could change our view.' },
  { id: 'depth', title: 'Depth before hype', bearing: 'East', body: 'Read the research, inspect the prototype, and talk with the people who have wrestled with the problem. The quality of that work matters more than the category label.' },
  { id: 'founder', title: 'Founder as compass', bearing: 'South', body: 'Look for an independent view of the opportunity and a way of working that turns that insight into proof. Back founders with the network and patience to do both.' },
  { id: 'evolution', title: 'Evolution, not prediction', bearing: 'West', body: 'Make each bet falsifiable. Keep early decisions reversible and follow what the technology and the market actually teach us.' },
] as const;

export const FOUNDERS = [
  { name: 'Krithik Puthalath', role: 'CEO & Co-founder, Zyphra', quote: 'What stood out about Defined was how quickly they got behind Zyphra and how grounded their conviction was. They asked the right questions, focused on the substance, and showed a level of clarity and commitment that is rare at the early stage.' },
  { name: 'Handol Kim', role: 'CEO & Co-founder, Variational AI', quote: 'More than just money, Mark rolls his sleeves-up and goes deep on AI to add real value by intros to key customers, partners, and investors.' },
  { name: 'Jackson Fregeau', role: 'CEO & Co-founder, Quandri', quote: 'Unlike others who talk in broad strokes, Defined showed an uncommon depth of understanding and backed it up with a network that actually delivered results.' },
  { name: 'Sankaet Pathak', role: 'CEO & Co-founder', quote: 'Mark’s hands-on, responsive, and genuinely collaborative approach sets him apart, making him an accessible and trusted partner who prioritizes our success.' },
] as const;

export const INSIGHTS: readonly FieldNote[] = [
  { title: 'Nexera acquired by Locus Robotics', label: 'May 19, 2026',
    body: 'Nexera’s adaptive end effector brings robotic grasping to Locus’s mobile manipulation work. It pairs sensing with a soft gripping surface to handle changes in shape and packaging between picks.' },
  { title: 'Zyphra and AMD partner to power Zyphra Cloud', label: 'May 6, 2026',
    body: 'Zyphra introduced a full-stack AI cloud on AMD Instinct accelerators with TensorWave. Its initial serverless inference service focuses on open-weight models and long-context workloads.' },
  { title: 'Honda and Mythic develop an efficient automotive AI chip', label: 'February 4, 2026',
    body: 'Honda R&D and Mythic are combining vehicle control expertise and analog compute-in-memory. Their joint development targets the energy spent moving model weights in future vehicle systems.' },
  { title: 'Variational AI and Merck collaborate on drug discovery', label: 'September 23, 2025',
    body: 'The partners are working on two small-molecule discovery targets. Variational AI will use its Enki platform to propose compounds, with Merck holding development and commercialization rights.' },
];

export const CHAPTER_LINKS = [
  ['df-cover', 'Frontier'], ['df-manifesto', 'Manifesto'], ['df-portfolio', 'Portfolio'],
  ['df-approach', 'Approach'], ['df-network', 'Network'],
] as const;
