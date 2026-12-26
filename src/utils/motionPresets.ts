import type { Transition, Variants } from 'motion/react';

export const STUDIO_SPRING_CARD: Transition = {
  type: 'spring',
  stiffness: 310,
  damping: 26,
  mass: 0.9,
};

export const STUDIO_SPRING_HOVER: Transition = {
  type: 'spring',
  stiffness: 440,
  damping: 25,
  mass: 0.7,
};

export const STUDIO_SPRING_TAP: Transition = {
  type: 'spring',
  stiffness: 520,
  damping: 28,
};

export const STUDIO_SPRING_PROGRESS: Transition = {
  type: 'spring',
  stiffness: 115,
  damping: 20,
  mass: 0.85,
};

export const dashboardStaggerContainer: Variants = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.06,
      delayChildren: 0.04,
    },
  },
};

export const dashboardMastheadVariants: Variants = {
  hidden: { opacity: 0, y: 16, scale: 0.99 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: STUDIO_SPRING_CARD,
  },
};

export const dashboardCardVariants: Variants = {
  hidden: { opacity: 0, y: 22, scale: 0.965 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: STUDIO_SPRING_CARD,
  },
};

export const kpiHoverMotion = {
  y: -5,
  scale: 1.015,
  transition: STUDIO_SPRING_HOVER,
};

export const bentoHoverMotion = {
  y: -3,
  scale: 1.005,
  transition: STUDIO_SPRING_HOVER,
};

export const tileHoverMotion = {
  y: -3,
  scale: 1.01,
  transition: STUDIO_SPRING_HOVER,
};

export const cardTapMotion = {
  scale: 0.978,
  transition: STUDIO_SPRING_TAP,
};
