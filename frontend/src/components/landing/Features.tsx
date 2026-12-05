import React from 'react';
import { 
  GraduationCap, 
  Hand, 
  Users, 
  Scissors, 
  Briefcase, 
  Award, 
  TrendingUp, 
  CheckCircle 
} from 'lucide-react';
import { featuresData } from '../../data/instituteData';
import { Feature, Language } from '../../types';
import { Coverflow } from '../shared/Coverflow';

type Slide = { kind: 'feature'; feature: Feature } | { kind: 'bonus' };

interface FeaturesProps {
  currentLang: Language;
}

export const Features: React.FC<FeaturesProps> = ({ currentLang }) => {
  const getIcon = (iconName: string, isCenter: boolean) => {
    // On the centre card the tile is black (light) or gold (dark): bright gold or on-gold icon.
    const cls = `w-6 h-6 transition-colors duration-500 ${isCenter ? 'text-gold dark:text-[#0F0F10]' : 'text-gold-ink'}`;
    const Icon = { GraduationCap, Hand, Users, Scissors, Briefcase, Award, TrendingUp }[iconName] ?? CheckCircle;
    return <Icon className={cls} aria-hidden />;
  };

  const slides: Slide[] = [...featuresData.map((feature) => ({ kind: 'feature' as const, feature })), { kind: 'bonus' }];
  const slideTitle = (slide: Slide) =>
    slide.kind === 'bonus'
      ? (currentLang === 'en' ? 'Salon Start-up Mentorship' : currentLang === 'am' ? 'የራስዎን ሳሎን ለመክፈት የምክር አገልግሎት' : 'Gorsa Mana Miidhaginaa Banuu')
      : (currentLang === 'en' ? slide.feature.title : currentLang === 'am' ? slide.feature.amharicTitle : (slide.feature.oromoTitle || slide.feature.title));

  return (
    <section id="why-us" className="py-24 bg-section relative transition-colors duration-300 overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center space-x-2 text-xs font-semibold tracking-widest uppercase text-gold-ink mb-2">
            <span>{currentLang === 'en' ? 'The Dare Advantage' : currentLang === 'am' ? 'የደሬ ኢንስቲትዩት ብልጫዎች' : 'Caalmaya Dhaabbata Dare'}</span>
          </div>

          <h2 className="font-serif text-3xl sm:text-5xl font-semibold text-ink leading-tight mb-4">
            {currentLang === 'en' ? 'Why Choose Dare Institute?' : currentLang === 'am' ? 'ለምን ደሬ ኢንስቲትዩትን ይመርጣሉ?' : 'Maaliif Dhaabbata Dare Filattu?'}
          </h2>

          <p className="text-body text-base">
            {currentLang === 'en'
              ? 'We provide more than just beauty classes. We build confident beauty professionals, business leaders, and master stylists.'
              : currentLang === 'am'
              ? 'ከመደበኛ ትምህርት በላይ የራስዎን ገቢ መፍጠር የሚያስችል የተሟላ የሙያ እና የቢዝነስ እውቀት እንሰጣለን።'
              : 'Barumsa kutaatiin alatti ogeessota miidhaginaa fi gaggeessitoota dandeessifna.'}
          </p>
        </div>

        {/* Features: 3D coverflow */}
        <Coverflow<Slide>
          items={slides}
          lang={currentLang}
          label={currentLang === 'en' ? 'Why choose Dare Institute' : currentLang === 'am' ? 'ለምን ደሬ ኢንስቲትዩት' : 'Maaliif Dhaabbata Dare'}
          getKey={(s) => (s.kind === 'bonus' ? 'bonus' : s.feature.id)}
          getTitle={slideTitle}
          stageClassName="h-[330px] sm:h-[310px] [--cf-step:48%] sm:[--cf-step:62%] lg:[--cf-step:78%]"
          cardClassName="w-[84%] sm:w-[52%] lg:w-[36%] -ml-[42%] sm:-ml-[26%] lg:-ml-[18%]"
          renderCard={(slide, { isCenter }) =>
            slide.kind === 'feature' ? (
              <div
                className={`h-full bg-tile border p-6 sm:p-8 relative group transition-all duration-500 overflow-hidden ${
                  isCenter ? 'border-gold shadow-xl' : 'border-gold/30'
                }`}
              >
                {/* Top accent line: full on the centre card */}
                <div className={`absolute top-0 left-0 h-[3px] bg-gold transition-all duration-500 ${isCenter ? 'w-full' : 'w-0'}`} />

                <div className={`p-3 border border-gold/30 w-fit mb-6 transition-colors duration-500 ${
                  isCenter ? 'bg-[#111111] dark:bg-gold' : 'bg-well'
                }`}>
                  {getIcon(slide.feature.icon, isCenter)}
                </div>

                <h3 className={`font-serif text-xl font-bold mb-2 transition-colors duration-500 ${isCenter ? 'text-gold-ink' : 'text-ink'}`}>
                  {slideTitle(slide)}
                </h3>

                <p className="text-sm sm:text-xs text-body leading-relaxed">
                  {currentLang === 'en' ? slide.feature.description : currentLang === 'am' ? slide.feature.amharicDescription : (slide.feature.oromoDescription || slide.feature.description)}
                </p>
              </div>
            ) : (
              <div className="h-full bg-[#111111] surface-dark dark:bg-[#171717] text-white p-6 sm:p-8 border border-gold flex flex-col justify-between relative shadow-xl overflow-hidden">
                <div>
                  <div className="text-xs font-mono tracking-widest text-gold-ink uppercase mb-2">
                    ★ {currentLang === 'en' ? 'Exclusive Benefit' : currentLang === 'am' ? 'ልዩ እድል' : 'Carraa Addaa'}
                  </div>
                  <h3 className="font-serif text-2xl font-bold text-white mb-3">{slideTitle(slide)}</h3>
                  <p className="text-sm sm:text-xs text-gray-300 leading-relaxed mb-6">
                    {currentLang === 'en'
                      ? 'Graduates receive guidance on salon licensing, equipment purchasing, client retention strategies, and pricing in Addis Ababa.'
                      : currentLang === 'am'
                      ? 'ተመርቀው ሲወጡ የራሳቸውን ሳሎን እንዴት እንደሚከፍቱ፣ እቃዎችን ከየት እንደሚያስመጡ እና ደንበኛ እንደሚያፈሩ ሙሉ ድጋፍ እናደርጋለን።'
                      : 'Eebbifamtootni hayyama, meeshaalee fi teessoo gabaa irratti gorsa argatu.'}
                  </p>
                </div>
                <a
                  href="#admissions"
                  className="inline-flex items-center min-h-[44px] space-x-2 text-xs font-semibold tracking-wider uppercase text-gold-ink hover:text-white transition-colors"
                >
                  <span>{currentLang === 'en' ? 'Learn Admission Steps' : currentLang === 'am' ? 'የምዝገባ ደረጃዎች' : 'Sadarkaa Galmee'}</span>
                  <span aria-hidden>→</span>
                </a>
              </div>
            )
          }
        />
      </div>
    </section>
  );
};
