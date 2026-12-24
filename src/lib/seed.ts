import type { MarkTier, PyqQuestion, Slot, Subject, TagKind } from './types';

type SeedPyq = Pick<PyqQuestion, 'id' | 'subject' | 'exam_tag' | 'year' | 'tier' | 'chapter' | 'text'>;

/** Placeholder questions so every tab looks complete on first launch. Replace with real papers. */
export const SAMPLE_PYQ: SeedPyq[] = [
  { id: 'seed-pyq-2-1', subject: 'Maths', exam_tag: 'Public Exam', year: 2024, tier: 2, chapter: 'Relations & Functions', text: '[Placeholder] Check whether the relation R = {(a, b)} is a function. Give a reason.' },
  { id: 'seed-pyq-2-2', subject: 'Science', exam_tag: 'Quarterly', year: 2024, tier: 2, chapter: 'Light', text: '[Placeholder] Define the power of a lens and state its SI unit.' },
  { id: 'seed-pyq-2-3', subject: 'Social Science', exam_tag: 'Half-Yearly', year: 2023, tier: 2, chapter: 'Indian Constitution', text: '[Placeholder] What is the significance of the Preamble?' },
  { id: 'seed-pyq-2-4', subject: 'Tamil', exam_tag: 'Public Exam', year: 2024, tier: 2, chapter: 'Grammar', text: '[Placeholder] Write the meaning of the given idiom in Tamil.' },
  { id: 'seed-pyq-2-5', subject: 'English', exam_tag: 'PTA/Model', year: 2024, tier: 2, chapter: 'Grammar', text: '[Placeholder] Change the voice of the sentence: "They built this house in 1990."' },
  { id: 'seed-pyq-5-1', subject: 'Maths', exam_tag: 'Public Exam', year: 2024, tier: 5, chapter: 'Geometry', text: '[Placeholder] Prove that the diagonals of a parallelogram bisect each other.' },
  { id: 'seed-pyq-5-2', subject: 'Science', exam_tag: 'Half-Yearly', year: 2023, tier: 5, chapter: 'Acids, Bases & Salts', text: '[Placeholder] Explain the properties of acids with three activities and their equations.' },
  { id: 'seed-pyq-5-3', subject: 'English', exam_tag: 'Quarterly', year: 2024, tier: 5, chapter: 'Prose', text: '[Placeholder] Write a short paragraph on the lesson\'s central message with two quotations.' },
  { id: 'seed-pyq-8-1', subject: 'Maths', exam_tag: 'Public Exam', year: 2024, tier: 8, chapter: 'Graph', text: '[Placeholder] Draw the graph of y = x² − 4x + 3 and find the roots from the graph. Label axes with scale.' },
  { id: 'seed-pyq-8-2', subject: 'Maths', exam_tag: 'Public Exam', year: 2023, tier: 8, chapter: 'Practical Geometry', text: '[Placeholder] Construct a triangle similar to a given triangle with scale factor 3/4. Show all construction lines.' },
  { id: 'seed-pyq-8-3', subject: 'Social Science', exam_tag: 'PTA/Model', year: 2024, tier: 8, chapter: 'Map', text: '[Placeholder] Mark the major rivers and hill stations of Tamil Nadu on the outline map and explain their role.' },
];

export const SAMPLE_TODAY: { slot: Slot; subject: Subject; chapter: string; prompt: string; max_marks: MarkTier; tag: TagKind; tag_ref: string }[] = [
  { slot: 'Q1', subject: 'Maths', chapter: 'Relations & Functions · Ex 1.1', prompt: 'Q.3: Check whether the relation is a function. Show every step.', max_marks: 2, tag: 'none', tag_ref: '' },
  { slot: 'Q2', subject: 'Maths', chapter: 'Algebra · Ex 2.3', prompt: 'Q.7: Find the HCF using Euclid’s division algorithm.', max_marks: 2, tag: 'none', tag_ref: '' },
  { slot: 'Q3', subject: 'Maths', chapter: 'Geometry · Ex 6.2', prompt: 'Prove the Basic Proportionality Theorem with a labelled diagram.', max_marks: 5, tag: 'compulsory', tag_ref: 'Q.28' },
  { slot: 'Q4', subject: 'Science', chapter: 'Light · Ch 10', prompt: 'Define the power of a lens. Give its SI unit.', max_marks: 2, tag: 'none', tag_ref: '' },
];
