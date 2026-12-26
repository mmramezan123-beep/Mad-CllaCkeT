import setArchitectStudioImg from '../assets/images/set_architect_studio_1795224500444.jpg';
import setCourtyardRainImg from '../assets/images/set_courtyard_rain_1795224501393.jpg';
import setBasementCorridorImg from '../assets/images/set_basement_corridor_1795224501099.jpg';
import setMetroDawnImg from '../assets/images/set_metro_dawn_1795224501802.jpg';
import {
  ActorFacing,
  ActorPose,
  AspectRatioPreset,
  CameraAngle,
  ShotSize,
  StoryboardActorPlacement,
  StoryboardShot,
  WardrobeSpec,
} from '../types/clacket';

export interface CameraBodySpec {
  id: string;
  brand: string;
  model: string;
  sensorLabel: string;
  sensorWidthMm: number;
  sensorHeightMm: number;
  circleOfConfusionMm: number;
  dynamicRangeStops: number;
  colorScienceNote: string;
  dailyRentToman: number;
}

export interface CinemaLensSpec {
  id: string;
  brand: string;
  series: string;
  origin: string;
  glassMaterial: string;
  coating: string;
  isAnamorphic: boolean;
  squeezeFactor: number;
  recommendedAspect: AspectRatioPreset;
  minTStop: number;
  focalLengthsMm: number[];
  bokehShape: 'oval' | 'circular' | 'triangular';
  bokehLabel: string;
  flareType: 'anamorphic_amber' | 'anamorphic_cyan' | 'vintage_gold' | 'clean';
  flareColor: string;
  halationColor: string;
  halationOpacity: number;
  vignetteStrength: number; // 0..1
  edgeSoftnessPx: number;
  grainOpacity: number;
  cssFilter: string;
  characterSummary: string;
  skinToneNote: string;
  dailyRentToman: number;
}

export interface LockedSetPreset {
  id: string;
  matchedSceneIds: string[];
  name: string;
  locationLabel: string;
  backdropUrl: string;
  setDescriptionEn: string;
  palette: { hex: string; label: string }[];
  defaultLightingMood: string;
  keyLightColor: string;
  keyLightSide: 'left' | 'right' | 'top';
  roomWidthM: number;
  roomDepthM: number;
  wardrobeHarmonyNote: string;
}

export interface LockedCastPreset {
  characterId: string;
  name: string;
  actorName: string;
  roleLabel: string;
  wardrobe: WardrobeSpec;
  defaultPose: ActorPose;
  heightScale: number;
}

export const CAMERA_BODIES: CameraBodySpec[] = [
  {
    id: 'arri_alexa_35',
    brand: 'ARRI',
    model: 'ALEXA 35',
    sensorLabel: 'Super 35 · 4.6K (28.0×19.2mm)',
    sensorWidthMm: 28.0,
    sensorHeightMm: 19.2,
    circleOfConfusionMm: 0.021,
    dynamicRangeStops: 17,
    colorScienceNote: 'REVEAL Color Science · رول‌آف هایلایت سینمایی و رنگ پوست طبیعی',
    dailyRentToman: 26_000_000,
  },
  {
    id: 'arri_mini_lf',
    brand: 'ARRI',
    model: 'ALEXA Mini LF',
    sensorLabel: 'Large Format · 4.5K (36.7×25.5mm)',
    sensorWidthMm: 36.7,
    sensorHeightMm: 25.54,
    circleOfConfusionMm: 0.03,
    dynamicRangeStops: 14.5,
    colorScienceNote: 'عمق میدان بسیار کم لارج‌فرمت · تفکیک سه‌بعدی سوژه از پس‌زمینه',
    dailyRentToman: 29_500_000,
  },
  {
    id: 'sony_venice_2',
    brand: 'Sony',
    model: 'VENICE 2 (8K)',
    sensorLabel: 'Full Frame · 8.6K (36.0×24.0mm)',
    sensorWidthMm: 36.0,
    sensorHeightMm: 24.0,
    circleOfConfusionMm: 0.029,
    dynamicRangeStops: 16,
    colorScienceNote: 'Dual Base ISO 800/3200 · عملکرد فوق‌العاده در سکانس‌های شب و نور کم',
    dailyRentToman: 24_000_000,
  },
  {
    id: 'red_vraptor_vv',
    brand: 'RED',
    model: 'V-RAPTOR 8K VV',
    sensorLabel: 'VistaVision · 8K (40.96×21.6mm)',
    sensorWidthMm: 40.96,
    sensorHeightMm: 21.6,
    circleOfConfusionMm: 0.032,
    dynamicRangeStops: 17,
    colorScienceNote: 'شارپنس فوق‌العاده، دامنه دینامیکی بالا و زاویه دید عریض ویستاویژن',
    dailyRentToman: 21_000_000,
  },
  {
    id: 'bmpcc_ursa_12k',
    brand: 'Blackmagic',
    model: 'URSA Cine 12K',
    sensorLabel: 'Super 35 / LF · (27.0×14.2mm)',
    sensorWidthMm: 27.03,
    sensorHeightMm: 14.25,
    circleOfConfusionMm: 0.02,
    dynamicRangeStops: 16,
    colorScienceNote: 'گزینه اقتصادی-حرفه‌ای با بافت رنگ گرم و فایل سبک BRAW',
    dailyRentToman: 11_500_000,
  },
];

export const CINEMA_LENSES: CinemaLensSpec[] = [
  {
    id: 'cooke_anamorphic_sf',
    brand: 'Cooke',
    series: 'Anamorphic /i Special Flare (2x)',
    origin: 'لستر، بریتانیا · شیشه لانتانیوم و پوشش Special Flare',
    glassMaterial: 'شیشه ارگانیک لانتانیوم با پوشش تک‌لایه Special Flare',
    coating: 'Special Flare Amber-Cyan',
    isAnamorphic: true,
    squeezeFactor: 2,
    recommendedAspect: '2.39:1',
    minTStop: 2.3,
    focalLengthsMm: [25, 32, 40, 50, 75, 100, 135],
    bokehShape: 'oval',
    bokehLabel: 'بوکه بیضوی ۲× (The Cooke Look)',
    flareType: 'anamorphic_amber',
    flareColor: '#F59E0B',
    halationColor: 'rgba(245, 158, 11, 0.24)',
    halationOpacity: 0.34,
    vignetteStrength: 0.44,
    edgeSoftnessPx: 0.7,
    grainOpacity: 0.14,
    cssFilter: 'contrast(1.06) saturate(1.06) sepia(0.14) brightness(0.98)',
    characterSummary: 'حس کلاسیک «Cooke Look»: رنگ پوست مخملی و گرم، بوکه بیضوی عمیق و فلر افقی کهربایی-فیروزه‌ای کنترل‌شده.',
    skinToneNote: 'گرم و لطیف — ایده‌آل برای درام شخصیت‌محور و نور تنگستن',
    dailyRentToman: 18_500_000,
  },
  {
    id: 'arri_master_prime',
    brand: 'ARRI / ZEISS',
    series: 'Master Prime (Spherical)',
    origin: 'اوبرکوخن، آلمان · شیشه فلورایت بدون اعوجاج',
    glassMaterial: 'شیشه فلورایت مدرن فوق‌تصحیح‌شده (Zero Breathing)',
    coating: 'ZEISS T* XP Multi-Coating',
    isAnamorphic: false,
    squeezeFactor: 1,
    recommendedAspect: '1.85:1',
    minTStop: 1.3,
    focalLengthsMm: [18, 25, 32, 40, 50, 75, 100, 135],
    bokehShape: 'circular',
    bokehLabel: 'بوکه دایره‌ای تمیز و دقیق',
    flareType: 'clean',
    flareColor: '#E2E8F0',
    halationColor: 'rgba(226, 232, 240, 0.08)',
    halationOpacity: 0.08,
    vignetteStrength: 0.18,
    edgeSoftnessPx: 0,
    grainOpacity: 0.06,
    cssFilter: 'contrast(1.14) saturate(1.02) brightness(1.02)',
    characterSummary: 'شارپنس تیغی از مرکز تا گوشه کادر حتی در T1.3، کنتراست بالا، بدون اعوجاج خطی و بدون تنفس فوکوس.',
    skinToneNote: 'خنثی و کلینیکال — مناسب معماری، تریلر دقیق و نورپردازی کنتراست‌بالا',
    dailyRentToman: 22_000_000,
  },
  {
    id: 'zeiss_super_speed_mk3',
    brand: 'ZEISS',
    series: 'Super Speed Mk III (Vintage 1980s)',
    origin: 'آلمان غربی · شیشه کلاسیک دهه ۸۰',
    glassMaterial: 'شیشه کلاسیک آسفریک با پوشش T* نسل قدیم',
    coating: 'Vintage T* Amber-Blue',
    isAnamorphic: false,
    squeezeFactor: 1,
    recommendedAspect: '1.85:1',
    minTStop: 1.3,
    focalLengthsMm: [18, 25, 35, 50, 65, 85],
    bokehShape: 'triangular',
    bokehLabel: 'بوکه سه‌گوش وینتج (T1.3)',
    flareType: 'vintage_gold',
    flareColor: '#38BDF8',
    halationColor: 'rgba(56, 189, 248, 0.18)',
    halationOpacity: 0.28,
    vignetteStrength: 0.52,
    edgeSoftnessPx: 0.9,
    grainOpacity: 0.18,
    cssFilter: 'contrast(0.95) saturate(0.92) hue-rotate(-4deg) brightness(0.97)',
    characterSummary: 'شخصیت فیلم‌نوآر کلاسیک: سایه‌های خنک و کم‌کنتراست، هالیشن نرم دور منابع نور و وینیتینگ طبیعی در دیافراگم باز.',
    skinToneNote: 'خنک-ارگانیک با بافت آنالوگ دهه ۸۰',
    dailyRentToman: 12_500_000,
  },
  {
    id: 'panavision_c_series',
    brand: 'Panavision',
    series: 'C-Series Anamorphic (2x Classic)',
    origin: 'هالیوود، آمریکا · استوانه‌ای کلاسیک',
    glassMaterial: 'المنت استوانه‌ای کلاسیک پانایژن با اعوجاج دراماتیک',
    coating: 'Classic Blue Anamorphic',
    isAnamorphic: true,
    squeezeFactor: 2,
    recommendedAspect: '2.39:1',
    minTStop: 2.0,
    focalLengthsMm: [35, 40, 50, 75, 100, 135],
    bokehShape: 'oval',
    bokehLabel: 'بوکه بیضوی کشیده با پیچش گوشه',
    flareType: 'anamorphic_cyan',
    flareColor: '#38BDF8',
    halationColor: 'rgba(56, 189, 248, 0.26)',
    halationOpacity: 0.36,
    vignetteStrength: 0.56,
    edgeSoftnessPx: 1.1,
    grainOpacity: 0.16,
    cssFilter: 'contrast(1.08) saturate(0.96) hue-rotate(-6deg) brightness(0.96)',
    characterSummary: 'امضای سینمای کلاسیک ۲.۳۹:۱: فلر افقی آبی کبالت برجسته، افت شارپنس شاعرانه در گوشه‌ها و حس سینمایی حماسی.',
    skinToneNote: 'سینمایی با سایه‌های آبی-نقره‌ای در شب‌های بارانی',
    dailyRentToman: 25_000_000,
  },
  {
    id: 'leica_summilux_c',
    brand: 'Leitz / Leica',
    series: 'Summilux-C (Spherical)',
    origin: 'وتسلار، آلمان · شیشه لایکا T1.4',
    glassMaterial: 'شیشه آپوکروماتیک لایکا بدون انحراف رنگی',
    coating: 'Leitz Multi-Layer Neutral',
    isAnamorphic: false,
    squeezeFactor: 1,
    recommendedAspect: '1.85:1',
    minTStop: 1.4,
    focalLengthsMm: [18, 21, 25, 29, 35, 40, 50, 65, 75, 100, 135],
    bokehShape: 'circular',
    bokehLabel: 'بوکه کرمی و انتقال فوکوس ابریشمی',
    flareType: 'clean',
    flareColor: '#FDE68A',
    halationColor: 'rgba(253, 230, 138, 0.12)',
    halationOpacity: 0.14,
    vignetteStrength: 0.24,
    edgeSoftnessPx: 0.2,
    grainOpacity: 0.09,
    cssFilter: 'contrast(1.07) saturate(1.1) sepia(0.05) brightness(1.0)',
    characterSummary: 'ترکیب کم‌نظیر شارپنس مدرن و لطافت شاعرانه: رنگ‌های اشباع و اصیل، فوکوس رول‌آف بسیار نرم و پوست طبیعی.',
    skinToneNote: 'غنی، اصیل و گرم-طبیعی بدون زردی اضافه',
    dailyRentToman: 20_500_000,
  },
  {
    id: 'canon_k35_vintage',
    brand: 'Canon',
    series: 'K35 Prime (1970s Vintage)',
    origin: 'توکیو، ژاپن · شیشه کلکسیونی دهه ۷۰',
    glassMaterial: 'شیشه آسفریک دهه ۷۰ با پوشش گرم کهربایی',
    coating: 'Canon SSC Warm Vintage',
    isAnamorphic: false,
    squeezeFactor: 1,
    recommendedAspect: '1.85:1',
    minTStop: 1.3,
    focalLengthsMm: [18, 24, 35, 55, 85],
    bokehShape: 'circular',
    bokehLabel: 'بوکه رؤیایی نرم با هاله طلایی',
    flareType: 'vintage_gold',
    flareColor: '#FBBF24',
    halationColor: 'rgba(251, 191, 36, 0.28)',
    halationOpacity: 0.38,
    vignetteStrength: 0.48,
    edgeSoftnessPx: 1.0,
    grainOpacity: 0.19,
    cssFilter: 'contrast(0.92) saturate(1.04) sepia(0.22) brightness(1.01)',
    characterSummary: 'نوستالژیک و طلایی: هالیشن پرنور در منابع نور داخلی، سایه‌های شیری کم‌کنتراست و حس خاطره‌انگیز فیلم ۳۵ میلی‌متری.',
    skinToneNote: 'بسیار گرم و لطیف — عالی برای فلش‌بک و فضای داخلی آفتابی',
    dailyRentToman: 16_000_000,
  },
  {
    id: 'atlas_orion_2x',
    brand: 'Atlas',
    series: 'Orion 2x Anamorphic (اقتصادی)',
    origin: 'آمریکا · آنامورفیک مدرن اقتصادی',
    glassMaterial: 'المنت آنامورفیک جلو با پوشش کهربایی-آبی',
    coating: 'Orion Streak Coating',
    isAnamorphic: true,
    squeezeFactor: 2,
    recommendedAspect: '2.39:1',
    minTStop: 2.0,
    focalLengthsMm: [32, 40, 50, 65, 80, 100],
    bokehShape: 'oval',
    bokehLabel: 'بوکه بیضوی ۲× با اعوجاج بشکه‌ای',
    flareType: 'anamorphic_amber',
    flareColor: '#F59E0B',
    halationColor: 'rgba(245, 158, 11, 0.2)',
    halationOpacity: 0.24,
    vignetteStrength: 0.4,
    edgeSoftnessPx: 0.6,
    grainOpacity: 0.12,
    cssFilter: 'contrast(1.09) saturate(1.03) sepia(0.08) brightness(0.99)',
    characterSummary: 'پکیج آنامورفیک اقتصادی و کاربردی برای تولید کم‌هزینه با حفظ ظاهر عریض ۲.۳۹:۱ و فلرهای جذاب.',
    skinToneNote: 'متعادل با کنتراست مدرن — بهترین نسبت هزینه به تصویر آنامورفیک',
    dailyRentToman: 9_800_000,
  },
];

export const LOCKED_SETS: LockedSetPreset[] = [
  {
    id: 'set_architect_studio',
    matchedSceneIds: ['scene_01'],
    name: 'دفتر کارگاه معماری عمارت (فیکس‌شده)',
    locationLabel: 'داخلی / روز · عمارت نوفل‌لوشاتو',
    backdropUrl: setArchitectStudioImg,
    setDescriptionEn:
      'Historic Tehran architectural studio interior in late afternoon, tall wooden arched windows with golden light shafts, wooden drafting table with rolled blueprints, glowing amber oil/desk lamp against dark charcoal plaster walls.',
    palette: [
      { hex: '#14171C', label: 'ذغالی دیوار' },
      { hex: '#D97706', label: 'کهربایی پنجره' },
      { hex: '#6E472B', label: 'چوب گردو' },
      { hex: '#D6C7B2', label: 'کاغذ نقشه' },
      { hex: '#2D3A3A', label: 'سایه سرد' },
    ],
    defaultLightingMood: 'نور مایل عصرگاهی از پنجره + چراغ رومیزی کهربایی',
    keyLightColor: '#F59E0B',
    keyLightSide: 'left',
    roomWidthM: 8.5,
    roomDepthM: 12,
    wardrobeHarmonyNote: 'پالتو ذغالی و پیراهن کرم آرش با نور کهربایی پنجره بیشترین تفکیک چهره را ایجاد می‌کند.',
  },
  {
    id: 'set_courtyard_rain',
    matchedSceneIds: ['scene_02'],
    name: 'حیاط عمارت زیر باران مصنوعی (فیکس‌شده)',
    locationLabel: 'خارجی / شب · حیاط مرکزی عمارت',
    backdropUrl: setCourtyardRainImg,
    setDescriptionEn:
      'Historic Iranian mansion brick courtyard at night during heavy rain, wet cobblestones reflecting warm amber wall lanterns and cool midnight blue shadows, central turquoise stone pool with rain ripples.',
    palette: [
      { hex: '#0C1622', label: 'شب سرمه‌ای' },
      { hex: '#1D6A74', label: 'حوض فیروزه‌ای' },
      { hex: '#E08E2B', label: 'فانوس دیواری' },
      { hex: '#3B4A3E', label: 'بارانی زیتونی' },
      { hex: '#1C1E24', label: 'سنگفرش خیس' },
    ],
    defaultLightingMood: 'شب بارانی · کنتراست سرد آبی و فانوس کهربایی',
    keyLightColor: '#38BDF8',
    keyLightSide: 'right',
    roomWidthM: 14,
    roomDepthM: 18,
    wardrobeHarmonyNote: 'بارانی زیتونی + شال آجری سارا روی پس‌زمینه آبی-فیروزه‌ای حوض تضاد مکمل ایده‌آل می‌سازد.',
  },
  {
    id: 'set_basement_corridor',
    matchedSceneIds: ['scene_03'],
    name: 'راهروی زیرزمین آجری (فیکس‌شده)',
    locationLabel: 'داخلی / شب · زیرزمین عمارت',
    backdropUrl: setBasementCorridorImg,
    setDescriptionEn:
      'Narrow historic arched brick basement corridor at night, atmospheric haze, single warm tungsten caged bulb hanging overhead casting dramatic chiaroscuro shadows on wet stone floor.',
    palette: [
      { hex: '#090A0D', label: 'تاریکی مطلق' },
      { hex: '#F59E0B', label: 'لامپ تنگستن' },
      { hex: '#593A22', label: 'آجر نم‌دار' },
      { hex: '#26211D', label: 'سنگفرش تاریک' },
      { hex: '#9A6324', label: 'هاله دود' },
    ],
    defaultLightingMood: 'نور سقفی تک‌منبعی تنگستن + مه کم‌تراکم (Chiaroscuro)',
    keyLightColor: '#F59E0B',
    keyLightSide: 'top',
    roomWidthM: 4.5,
    roomDepthM: 15,
    wardrobeHarmonyNote: 'بک‌لایت لامپ سقفی روی شانه پالتو مشکی تعقیب‌کننده و پیراهن روشن آرش سیلوئت قوی می‌سازد.',
  },
  {
    id: 'set_metro_dawn',
    matchedSceneIds: ['scene_04'],
    name: 'ورودی ایستگاه مترو — سپیده‌دم (فیکس‌شده)',
    locationLabel: 'خارجی / سپیده‌دم · میدان ولیعصر',
    backdropUrl: setMetroDawnImg,
    setDescriptionEn:
      'Brutalist Tehran metro station plaza at foggy blue-hour dawn, wet pavement reflecting pale steel-blue mist and warm amber sodium streetlights, concrete arches receding in perspective.',
    palette: [
      { hex: '#537188', label: 'مه سپیده‌دم' },
      { hex: '#1E2732', label: 'بتن خیس' },
      { hex: '#F59E0B', label: 'چراغ سدیمی' },
      { hex: '#9DB2BF', label: 'آسمان سرد' },
      { hex: '#A64B2A', label: 'اکسنت آجری' },
    ],
    defaultLightingMood: 'ساعت آبی سپیده‌دم + چراغ‌های سدیمی نارنجی',
    keyLightColor: '#60A5FA',
    keyLightSide: 'left',
    roomWidthM: 16,
    roomDepthM: 22,
    wardrobeHarmonyNote: 'پالتوهای تیره با اکسنت آجری و کیف چرم عسلی در مه آبی سپیده‌دم نقطه کانونی دقیق ایجاد می‌کنند.',
  },
];

export const LOCKED_CAST_PRESETS: LockedCastPreset[] = [
  {
    characterId: 'char_arash',
    name: 'آرش (معمار)',
    actorName: 'پیمان کاظمی',
    roleLabel: 'نقش اول مرد · تست لباس فیکس‌شده #۱',
    defaultPose: 'standing',
    heightScale: 1.02,
    wardrobe: {
      coatColor: '#1E242B',
      shirtColor: '#E6D7C3',
      trouserColor: '#18202B',
      accentColor: '#9A5B25',
      skinTone: '#DFB695',
      hairColor: '#1B1816',
      coatStyle: 'overcoat',
      costumeLabel: 'پالتو پشمی ذغالی + پیراهن کرم + کیف نقشه چرم عسلی',
      hasProp: 'briefcase',
    },
  },
  {
    characterId: 'char_sara',
    name: 'سارا (بازرس)',
    actorName: 'نگار رحیمی',
    roleLabel: 'نقش اول زن · تست لباس فیکس‌شده #۲',
    defaultPose: 'talking',
    heightScale: 0.96,
    wardrobe: {
      coatColor: '#3B4A3E',
      shirtColor: '#23282D',
      trouserColor: '#15171C',
      accentColor: '#A64B2A',
      skinTone: '#E8C4A6',
      hairColor: '#2A1D15',
      coatStyle: 'trench',
      costumeLabel: 'بارانی ترنچ زیتونی تیره + شال بافت آجری + پرونده',
      hasProp: 'folder',
    },
  },
  {
    characterId: 'char_kian',
    name: 'استاد کیان',
    actorName: 'بهرام شریفی',
    roleLabel: 'معمار پیشکسوت · تست لباس فیکس‌شده #۳',
    defaultPose: 'examining',
    heightScale: 0.99,
    wardrobe: {
      coatColor: '#5C4033',
      shirtColor: '#D8CCB8',
      trouserColor: '#2F333A',
      accentColor: '#B5812B',
      skinTone: '#D6AE8E',
      hairColor: '#94A3B8',
      coatStyle: 'blazer',
      costumeLabel: 'کت تویید قهوه‌ای + جلیقه خردلی تیره + شلوار طوسی',
      hasProp: 'folder',
    },
  },
  {
    characterId: 'char_pursuer',
    name: 'تعقیب‌کننده',
    actorName: 'سیاوش مرادی',
    roleLabel: 'آنتاگونیست · تست لباس فیکس‌شده #۴',
    defaultPose: 'running',
    heightScale: 1.05,
    wardrobe: {
      coatColor: '#13161B',
      shirtColor: '#292F3A',
      trouserColor: '#111318',
      accentColor: '#475569',
      skinTone: '#CFA688',
      hairColor: '#111111',
      coatStyle: 'jacket',
      costumeLabel: 'کاپشن بارانی مشکی مات + هودی دودی + بوت تیره',
      hasProp: 'none',
    },
  },
  {
    characterId: 'char_extra_1',
    name: 'هنرور (رهگذر)',
    actorName: 'واحد هنرور (EXT)',
    roleLabel: 'پس‌زمینه · لباس فیکس پالت فیلم',
    defaultPose: 'walking',
    heightScale: 0.98,
    wardrobe: {
      coatColor: '#5F564A',
      shirtColor: '#B8B2A6',
      trouserColor: '#233040',
      accentColor: '#64748B',
      skinTone: '#DCB697',
      hairColor: '#231F1D',
      coatStyle: 'cardigan',
      costumeLabel: 'پالتو خاکی مات + شال طوسی + چتر مشکی',
      hasProp: 'umbrella',
    },
  },
];

export const SHOT_SIZE_LABELS: Record<ShotSize, { short: string; label: string; zoomHint: number }> = {
  EWS: { short: 'EWS', label: 'اکستریم واید (معرفی فضا)', zoomHint: 0.92 },
  WS: { short: 'WS', label: 'واید شات (نمای کامل صحنه)', zoomHint: 1.0 },
  FS: { short: 'FS', label: 'فول شات (قدی کامل)', zoomHint: 1.08 },
  MS: { short: 'MS', label: 'مدیوم شات (کمر به بالا)', zoomHint: 1.2 },
  MCU: { short: 'MCU', label: 'مدیوم کلوزآپ (سینه به بالا)', zoomHint: 1.34 },
  CU: { short: 'CU', label: 'کلوزآپ (چهره)', zoomHint: 1.52 },
  ECU: { short: 'ECU', label: 'اکستریم کلوزآپ (جزئیات)', zoomHint: 1.72 },
  OTS: { short: 'OTS', label: 'روی شانه (Over The Shoulder)', zoomHint: 1.26 },
  POV: { short: 'POV', label: 'نقطه دید کاراکتر (POV)', zoomHint: 1.15 },
};

export const CAMERA_ANGLE_LABELS: Record<CameraAngle, { label: string; horizonShiftPx: number; tiltDeg: number }> = {
  eye_level: { label: 'هم‌سطح چشم (Eye-Level)', horizonShiftPx: 0, tiltDeg: 0 },
  low_angle: { label: 'سرپایین / لو انگل (قدرت)', horizonShiftPx: 22, tiltDeg: 0 },
  high_angle: { label: 'سربالا / های انگل (آسیب‌پذیری)', horizonShiftPx: -24, tiltDeg: 0 },
  dutch: { label: 'کج / داچ انگل (تنش روانی)', horizonShiftPx: 0, tiltDeg: -7 },
  overhead: { label: 'نمای سقفی (Top-Down)', horizonShiftPx: -34, tiltDeg: 0 },
};

export const POSE_LABELS: Record<ActorPose, string> = {
  standing: 'ایستاده (آماده)',
  walking: 'در حال قدم زدن',
  running: 'دویدن / تعقیب',
  sitting: 'نشسته',
  talking: 'مکالمه و اشاره',
  ots_back: 'پشت به دوربین (OTS)',
  examining: 'خم‌شده / بررسی سند',
};

export const FACING_LABELS: Record<ActorFacing, string> = {
  front: 'روبه‌رو به دوربین',
  right: 'نگاه به راست',
  left: 'نگاه به چپ',
  back: 'پشت به دوربین',
};

export const CAMERA_MOVEMENTS = [
  'ثابت روی سه‌پایه (Static)',
  'دالی آرام به جلو (Slow Push-In)',
  'دالی عقب (Pull Back)',
  'پن تعقیبی (Pan Follow)',
  'استدی‌کم همراه بازیگر (Steadicam)',
  'روی دست پرتنش (Handheld)',
  'کرین بالا رونده (Crane Up)',
];

export const T_STOP_OPTIONS = [1.3, 1.4, 2.0, 2.3, 2.8, 4.0, 5.6, 8.0, 11.0];

export interface OpticalComputation {
  hfovDeg: number;
  vfovDeg: number;
  equiv35mm: number;
  nearDofM: number;
  farDofM: number;
  dofSpanLabel: string;
  hyperfocalM: number;
  bgBlurPx: number;
  viewZoom: number;
}

/**
 * Computes physically grounded cinema lens FOV, 35mm equivalence, and Depth-of-Field bounds.
 */
export function computeOptics(
  camera: CameraBodySpec,
  lens: CinemaLensSpec,
  focalLengthMm: number,
  tStop: number,
  focusDistanceM: number
): OpticalComputation {
  const effectiveSensorW = camera.sensorWidthMm * lens.squeezeFactor;
  const hfovRad = 2 * Math.atan(effectiveSensorW / (2 * focalLengthMm));
  const vfovRad = 2 * Math.atan(camera.sensorHeightMm / (2 * focalLengthMm));
  const hfovDeg = Math.round((hfovRad * 180) / Math.PI * 10) / 10;
  const vfovDeg = Math.round((vfovRad * 180) / Math.PI * 10) / 10;

  // 35mm full-frame horizontal equivalence
  const equiv35mm = Math.round((focalLengthMm * 36) / effectiveSensorW);

  // Depth of field via hyperfocal distance H = f^2 / (N * c) + f (all in mm)
  const f = focalLengthMm;
  const N = Math.max(tStop, lens.minTStop);
  const c = camera.circleOfConfusionMm;
  const H_mm = (f * f) / (N * c) + f;
  const s_mm = focusDistanceM * 1000;

  const nearMm = (s_mm * (H_mm - f)) / (H_mm + s_mm - 2 * f);
  const nearDofM = Math.max(0.3, Math.round((nearMm / 1000) * 100) / 100);

  let farDofM = 999;
  if (s_mm < H_mm) {
    const farMm = (s_mm * (H_mm - f)) / (H_mm - s_mm);
    farDofM = Math.min(999, Math.round((farMm / 1000) * 100) / 100);
  }

  const dofSpanLabel =
    farDofM >= 100 ? `${nearDofM.toFixed(1)}m تا ∞` : `${nearDofM.toFixed(1)}m تا ${farDofM.toFixed(1)}m`;

  // Background defocus estimate (assuming backdrop ~14m deep)
  const bgDist = 14;
  const bgBlurPx = computeActorDefocusPx(bgDist, focusDistanceM, focalLengthMm, N, camera.sensorWidthMm);

  // Realistic viewfinder crop zoom relative to 32mm baseline
  const rawZoom = (focalLengthMm / 32) * (36 / effectiveSensorW);
  const viewZoom = Math.max(0.92, Math.min(2.15, 0.85 + rawZoom * 0.24));

  return {
    hfovDeg,
    vfovDeg,
    equiv35mm,
    nearDofM,
    farDofM,
    dofSpanLabel,
    hyperfocalM: Math.round((H_mm / 1000) * 10) / 10,
    bgBlurPx: Math.min(9, bgBlurPx),
    viewZoom,
  };
}

/**
 * Estimates optical circle-of-confusion blur in CSS pixels for an actor at distanceM.
 */
export function computeActorDefocusPx(
  subjectDistanceM: number,
  focusDistanceM: number,
  focalLengthMm: number,
  tStop: number,
  sensorWidthMm: number
): number {
  const delta = Math.abs(subjectDistanceM - focusDistanceM);
  if (delta < 0.22) return 0;
  // Optical blur scales roughly with (f^2 / (N * s)) * (|d - s| / d)
  const sensorFactor = sensorWidthMm / 28;
  const strength =
    ((focalLengthMm * focalLengthMm) / (Math.max(1.2, tStop) * Math.max(1.0, focusDistanceM) * 420)) *
    (delta / Math.max(1.2, subjectDistanceM)) *
    sensorFactor;
  return Math.min(11, Math.round(strength * 10) / 10);
}

export function resolveSetForScene(sceneId: string, preferredSetId?: string): LockedSetPreset {
  if (preferredSetId) {
    const exact = LOCKED_SETS.find((s) => s.id === preferredSetId);
    if (exact) return exact;
  }
  const byScene = LOCKED_SETS.find((s) => s.matchedSceneIds.includes(sceneId));
  return byScene ?? LOCKED_SETS[1];
}

export function buildSeedStoryboardShots(): Omit<
  StoryboardShot,
  'ownerId' | 'projectId' | 'createdAt' | 'updatedAt'
>[] {
  const arash = LOCKED_CAST_PRESETS[0];
  const sara = LOCKED_CAST_PRESETS[1];
  const kian = LOCKED_CAST_PRESETS[2];
  const pursuer = LOCKED_CAST_PRESETS[3];

  const makeActor = (
    preset: LockedCastPreset,
    idx: number,
    overrides: Partial<StoryboardActorPlacement>
  ): StoryboardActorPlacement => ({
    instanceId: `act_${preset.characterId}_${idx}`,
    characterId: preset.characterId,
    name: preset.name,
    roleLabel: preset.roleLabel,
    xPercent: 50,
    distanceM: 4,
    pose: preset.defaultPose,
    facing: 'front',
    heightScale: preset.heightScale,
    wardrobe: { ...preset.wardrobe },
    ...overrides,
  });

  return [
    {
      shotId: 'sb_shot_01',
      sceneId: 'scene_02',
      sceneNumber: '12A',
      shotNumber: '1A',
      orderIndex: 0,
      title: 'رویارویی تنش‌زا کنار حوض زیر باران',
      setId: 'set_courtyard_rain',
      lightingMood: 'شب بارانی · کنتراست سرد آبی و فانوس کهربایی',
      shotSize: 'WS',
      cameraAngle: 'eye_level',
      cameraMovement: 'دالی آرام به جلو (Slow Push-In)',
      cameraBodyId: 'arri_alexa_35',
      lensBrandId: 'cooke_anamorphic_sf',
      focalLengthMm: 40,
      tStop: 2.3,
      focusDistanceM: 4.2,
      aspectRatio: '2.39:1',
      durationSec: 7,
      actors: [
        makeActor(arash, 1, { xPercent: 34, distanceM: 4.2, pose: 'standing', facing: 'right' }),
        makeActor(sara, 2, { xPercent: 64, distanceM: 3.9, pose: 'talking', facing: 'left' }),
      ],
      actionNotes: 'آرش زیر باران شدید کنار حوض می‌ایستد؛ سارا پرونده را بالا می‌آورد و با فاصله امن مقابل او قرار می‌گیرد.',
      dialogue: 'سارا: «این نقشه بیست سال پیش از بایگانی عمارت خارج شده... چطور دست تو افتاده آرش؟»',
      directorNotes: 'بوکه بیضوی فانوس‌های پس‌زمینه و فلر کهربایی کوک روی قطرات باران حفظ شود.',
    },
    {
      shotId: 'sb_shot_02',
      sceneId: 'scene_02',
      sceneNumber: '12A',
      shotNumber: '1B',
      orderIndex: 1,
      title: 'روی شانه آرش — کلوز واکنش سارا',
      setId: 'set_courtyard_rain',
      lightingMood: 'شب بارانی · کنتراست سرد آبی و فانوس کهربایی',
      shotSize: 'OTS',
      cameraAngle: 'eye_level',
      cameraMovement: 'ثابت روی سه‌پایه (Static)',
      cameraBodyId: 'arri_alexa_35',
      lensBrandId: 'cooke_anamorphic_sf',
      focalLengthMm: 75,
      tStop: 2.3,
      focusDistanceM: 3.4,
      aspectRatio: '2.39:1',
      durationSec: 5,
      actors: [
        makeActor(arash, 1, { xPercent: 24, distanceM: 1.8, pose: 'ots_back', facing: 'back' }),
        makeActor(sara, 2, { xPercent: 60, distanceM: 3.4, pose: 'talking', facing: 'left' }),
      ],
      actionNotes: 'شانه خیس پالتوی آرش در پیش‌زمینه محو (بوکه) و تمرکز کامل فوکوس روی چهره و شال آجری سارا.',
      dialogue: 'آرش: «اگر قرار بود پنهانش کنم، امشب وسط این حیاط منتظرت نمی‌ماندم.»',
      directorNotes: 'فوکوس روی ۳.۴ متر قفل شود تا شانه آرش در ۱.۸ متر کاملاً نرم و دراماتیک بیفتد.',
    },
    {
      shotId: 'sb_shot_03',
      sceneId: 'scene_03',
      sceneNumber: '14',
      shotNumber: '2A',
      orderIndex: 2,
      title: 'تعقیب در راهروی زیرزمین با لنز آنامورفیک',
      setId: 'set_basement_corridor',
      lightingMood: 'نور سقفی تک‌منبعی تنگستن + مه کم‌تراکم (Chiaroscuro)',
      shotSize: 'FS',
      cameraAngle: 'low_angle',
      cameraMovement: 'استدی‌کم همراه بازیگر (Steadicam)',
      cameraBodyId: 'sony_venice_2',
      lensBrandId: 'panavision_c_series',
      focalLengthMm: 35,
      tStop: 2.0,
      focusDistanceM: 3.2,
      aspectRatio: '2.39:1',
      durationSec: 6,
      actors: [
        makeActor(arash, 1, { xPercent: 46, distanceM: 3.2, pose: 'running', facing: 'front' }),
        makeActor(pursuer, 2, { xPercent: 56, distanceM: 8.6, pose: 'running', facing: 'front' }),
      ],
      actionNotes: 'آرش زیر لامپ آویز می‌دود و سیلوئت تعقیب‌کننده در عمق ۸.۶ متری داخل مه و فلر آبی پاناویژن دیده می‌شود.',
      dialogue: '(صدای نفس‌نفس زدن و انعکاس قدم‌ها روی سنگفرش خیس زیرزمین)',
      directorNotes: 'لنز C-Series برای ایجاد فلر افقی آبی از لامپ سقفی و کشیدگی دراماتیک راهرو.',
    },
    {
      shotId: 'sb_shot_04',
      sceneId: 'scene_01',
      sceneNumber: '04',
      shotNumber: '1A',
      orderIndex: 3,
      title: 'کشف نقشه گمشده در کارگاه معماری',
      setId: 'set_architect_studio',
      lightingMood: 'نور مایل عصرگاهی از پنجره + چراغ رومیزی کهربایی',
      shotSize: 'MS',
      cameraAngle: 'eye_level',
      cameraMovement: 'دالی آرام به جلو (Slow Push-In)',
      cameraBodyId: 'arri_mini_lf',
      lensBrandId: 'canon_k35_vintage',
      focalLengthMm: 55,
      tStop: 1.4,
      focusDistanceM: 2.8,
      aspectRatio: '1.85:1',
      durationSec: 6,
      actors: [
        makeActor(arash, 1, { xPercent: 38, distanceM: 2.8, pose: 'examining', facing: 'right' }),
        makeActor(kian, 2, { xPercent: 64, distanceM: 3.8, pose: 'standing', facing: 'left' }),
      ],
      actionNotes: 'آرش روی میز نقشه خم می‌شود و با نور مایل پنجره، لایه پنهان طرح را پیدا می‌کند؛ استاد کیان در سکوت نظاره‌گر است.',
      dialogue: 'استاد کیان: «بهت گفته بودم بعضی دیوارها فقط برای پنهان کردن ساخته می‌شوند.»',
      directorNotes: 'شیشه Canon K35 در T1.4 هالیشن گرم و نوستالژیک روی ذرات غبار نور پنجره ایجاد می‌کند.',
    },
  ];
}
