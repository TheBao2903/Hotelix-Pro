import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface BackToTopButtonProps {
  bottomClass?: string;
}

export const BackToTopButton: React.FC<BackToTopButtonProps> = ({ bottomClass = 'bottom-[76px]' }) => {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setVisible(window.scrollY > 360);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleScrollTop = () => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  };

  return (
    <button
      type="button"
      onClick={handleScrollTop}
      aria-label={t('common.scrollToTop')}
      title={t('common.scrollToTop')}
      tabIndex={visible ? 0 : -1}
      aria-hidden={!visible}
      className={`fixed right-4 ${bottomClass} z-40 w-12 h-12 rounded-full bg-surface-card/95 backdrop-blur-sm border border-border-hairline text-primary shadow-md flex items-center justify-center hover:bg-primary hover:text-white hover:border-primary transition-[opacity,transform,background-color,color,border-color] duration-200 active:scale-95 ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2 pointer-events-none'
      }`}
    >
      <ArrowUp className="w-4 h-4" />
    </button>
  );
};
