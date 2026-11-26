'use client';

import { motion } from 'framer-motion';

export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'tween', duration: 0.3, ease: 'easeOut' }}
      style={{ display: 'block', minHeight: '100vh', width: '100%' }}
    >
      {children}
    </motion.div>
  );
}
