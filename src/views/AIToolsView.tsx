import {checkedImage} from '../services/portraitCheck';
import {portraitReference} from '../components/donorCrop';
import type {FaceFocus} from '../../shared/photoFrame';
import {faceEdit,focusedFaceEdit} from '../components/photoDirections';
import {locationPrompt} from '../../shared/referenceRoles';
import {bodyDirection,tattooDirection,fillId,upscaleId,type PhotoFrame} from '../../shared/photoFrame';
import {editImageJob} from '../services/mediaJobService';
import {Continuity} from '../components/Continuity';
import {useMode} from '../components/StudioRouting';
import {useAgentBrief} from '../components/AgentBrief';
import {videoEditor,automatic,routeLabel} from '../../shared/studioRouting';
import CreativeLab,{labIds} from '../components/CreativeLab';
import '../components/ToolDirectory.css';
import type { ToolMedia } from '../components/editingTools';
import { shelves } from '../components/toolCatalog';
import { soundCardId } from '../../shared/studioCatalog';
import { restoreToolList, soundDestination, soundTools } from '../components/soundTools';
import ToolDirectory from '../components/ToolDirectory';
import {lazy as loadEditor, Suspense as EditorLoading} from 'react';
const CallReel=loadEditor(()=>import('../components/CallReel'));
const ConversationStudio=loadEditor(()=>import('../components/ConversationStudio'));
const VideoSkin=loadEditor(()=>import('../components/VideoSkin'));
const VideoRepair=loadEditor(()=>import('../components/VideoRepair'));
const VideoRetake=loadEditor(()=>import('../components/VideoRetake'));
import CreativeDesk, { deskIds } from '../components/CreativeDesk';
import ProductStudio from '../components/ProductStudio';
import { Package } from 'lucide-react';
import CompanyModelSelect from '../components/CompanyModelSelect';
import CarouselCreator from '../components/CarouselCreator';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Layers,
  Wand2, 
  Weight, 
  Dumbbell, 
  PenTool, 
  Plane, 
  Expand, 
  Image as ImageIcon,
  Upload,
  Loader2,
  ChevronLeft,
  Settings2,
  X,
  Droplets,
  Camera,
  ArrowLeftRight,
  Shield,
  Sparkles,
  Eraser,
  Shirt,
  Mic,
  Video,
  AlertTriangle,
  ArrowUpCircle,
  Copy,
  CheckCircle2,
  Zap,
  FileText,
  Cpu,
  Check,
  Download,
  ChevronDown,
  Box,
  FolderHeart,
  Pencil,
  Users,
  ZoomIn,
  Search,
  Star,
  Clock
} from 'lucide-react';
import { Persona, NavActions } from '../types';
import { api } from '../services/apiService';
import { editImage, faceSwap, removeBackground, virtualTryOn, fetchEditModels, upscaleImage, fetchUpscaleModels, fetchVideoModels, fetchAngleModels, generateAngleImage, ANGLE_MODELS, type ModelInfo } from '../services/imageService';
import BeforeAfterSlider from '../components/BeforeAfterSlider';
import { processImageFile } from '../utils/imageProcessing';
import { generatePersonaContent } from '../utils/personaEngine';
import VoiceStudio from '../components/VoiceStudio';
import TalkingHeadStudio from '../components/TalkingHeadStudio';
import StoryChainStudio from '../components/StoryChainStudio';
import HeadshotStudio from '../components/HeadshotStudio';
import {outfitDirection} from '../components/styleDirections';
import TimeMachine from '../components/TimeMachine';
import HairstyleTryOn from '../components/HairstyleTryOn';
import MotionControlStudio from '../components/MotionControlStudio';
import ThreeDStudio from '../components/ThreeDStudio';
import BatchImageStudio from '../components/BatchImageStudio';
import {skinPrompt,type SkinArea} from '../components/photoEdits';
import InpaintStudio from '../components/InpaintStudio';
import BatchFaceSwapStudio from '../components/BatchFaceSwapStudio';
import GroupPhotoshootStudio from '../components/GroupPhotoshootStudio';
import { AssetPickerModal } from '../components/AssetPickerModal';
import { accountLocalStorage, accountSessionStorage } from '../utils/accountStorage';
import toast from 'react-hot-toast';

interface AIToolsViewProps {
  toolMedia?: ToolMedia;
  marketing?: {id:string; icon:typeof Package}[];
  marketingRecent?: string[];
  onMarketing?: (id:string) => void;
  persona: Persona;
  personas: Persona[];
  onSelectPersona: (id: string) => void;
  nav: NavActions;
  initialTool?: string;
  onToolOpenChange?: (open: boolean) => void;
  billingInfo?: any;
}

type ToolType = 'call-reel' | 'conversation' | 'retake' | 'product-studio' | 'carousel-creator' | 'beautify' | 'morph' | 'muscle' | 'ink' | 'teleport' | 'canvas' | 'face-swap' | 'bg-remover' | 'virtual-tryon' | 'video-edit' | 'skin-enhancer' | 'upscaler' | 'camera-angles' | 'inpaint' | '3d-studio' | 'batch-face-swap' | 'batch-edit' | 'group-photoshoot' | null;

const TOOLS = [
  {id:'retake',title:'Selective Retake',icon:Wand2,desc:'Redo a selected area.',color:'from-pink-500 to-rose-500',demoBefore:'/toolkit/retake0.jpg',demoAfter:'/toolkit/retake1.jpg'},
  {id:'product-studio',title:'Product Studio',icon:Package,desc:'Plan product placement photos, videos and UGC ads.',color:'from-[var(--accent-primary)] to-[var(--accent-secondary)]',demoBefore:'/examples/showcase_haute_couture.png',demoAfter:'/examples/showcase_haute_couture.png'},
  {id:'carousel-creator',title:'Carousel Creator',icon:Layers,desc:'Design swipeable Instagram and TikTok posts with editable slides, persona photos, and JPG exports.',color:'from-[var(--accent-primary)] to-[var(--accent-secondary)]',demoBefore:'/demo/carousel-creator.svg',demoAfter:'/demo/carousel-creator.svg'},
  { 
    id: 'beautify', title: 'Beautify Core', icon: Droplets, 
    desc: 'Refine nose contours, smooth undereyes and skin perfectly.', 
    color: 'from-[var(--accent-primary)] to-[var(--accent-secondary)]',
    demoBefore: '/demo/beautify_before.png',
    demoAfter: '/demo/beautify_after.png',
  },
  { 
    id: 'skin-enhancer', title: 'Skin Enhancer', icon: Sparkles, 
    desc: 'Blemish removal, skin smoothing, and texture enhancement in batch.', 
    color: 'from-[var(--accent-primary)] to-[var(--accent-secondary)]',
    demoBefore: '/demo/skin_enhancer_before.jpg',
    demoAfter: '/demo/skin_enhancer_after.jpg',
  },
  { 
    id: 'face-swap', title: 'Face Swap', icon: ArrowLeftRight, 
    desc: 'Swap faces between any two images with one click.', 
    color: 'from-[var(--accent-primary)] to-[var(--accent-secondary)]',
    demoBefore: '/demo/faceswap_before.png',
    demoAfter: '/demo/faceswap_after.png',
  },
  { 
    id: 'virtual-tryon', title: 'Virtual Try-On', icon: Shirt, 
    desc: 'See any outfit on your persona — upload clothing photos.', 
    color: 'from-[var(--accent-primary)] to-[var(--accent-secondary)]',
    demoBefore: '/demo/tryon_before.png',
    demoAfter: '/demo/tryon_after.png',
  },
  { 
    id: 'group-photoshoot', title: 'Group Crossover Shoot', icon: Users, 
    desc: 'Combine saved personas and uploaded portraits.',
    color: 'from-[var(--accent-primary)] to-[var(--accent-secondary)]',
    demoBefore: '/demo/faceswap_before.png',
    demoAfter: '/demo/teleport_after.png',
  },
  { 
    id: 'morph', title: 'Body Morph', icon: Weight, 
    desc: 'Adjust perceived body weight seamlessly.', 
    color: 'from-[var(--accent-primary)] to-[var(--accent-secondary)]',
    demoBefore: '/demo/bodymorph_before.png',
    demoAfter: '/demo/bodymorph_after.png',
  },
  { 
    id: 'muscle', title: 'Muscle Sculpt', icon: Dumbbell, 
    desc: 'Add muscular definition, vascularity, or bulk.', 
    color: 'from-[var(--accent-primary)] to-[var(--accent-secondary)]',
    demoBefore: '/demo/muscle_before.png',
    demoAfter: '/demo/muscle_after.png',
  },
  { 
    id: 'ink', title: 'Ink Studio', icon: PenTool, 
    desc: 'Apply photorealistic tattoos to designated regions.', 
    color: 'from-[var(--accent-primary)] to-[var(--accent-secondary)]',
    demoBefore: '/demo/ink_before.png',
    demoAfter: '/demo/ink_after.png',
  },
  { 
    id: 'teleport', title: 'Teleport', icon: Plane, 
    desc: 'Relocate subject to global destinations cleanly.', 
    color: 'from-[var(--accent-primary)] to-[var(--accent-secondary)]',
    demoBefore: '/demo/teleport_before.png',
    demoAfter: '/demo/teleport_after.png',
  },
  { 
    id: 'canvas', title: 'Outpaint (extend)', icon: Expand, 
    desc: 'Intelligently widen or extend the frame bounds without changing the subject.', 
    color: 'from-[var(--accent-primary)] to-[var(--accent-secondary)]',
    demoBefore: '/demo/canvas_before.png?v=2',
    demoAfter: '/demo/canvas_after.png?v=2',
  },
  { 
    id: 'bg-remover', title: 'BG Remover', icon: Eraser, 
    desc: 'Remove backgrounds instantly — clean transparent PNGs.', 
    color: 'from-[var(--accent-primary)] to-[var(--accent-secondary)]',
    demoBefore: '/demo/bgremover_before.png',
    demoAfter: '/demo/bgremover_after.png',
  },
  { 
    id: 'camera-angles', title: 'Camera Angles', icon: Camera, 
    desc: 'Generate 9-angle identity sheets or adjust camera perspective.', 
    color: 'from-[var(--accent-primary)] to-[var(--accent-secondary)]',
    demoBefore: '/demo/camera-angle-front.jpg',
    demoAfter: '/demo/camera-angle-side.jpg',
  },
  { 
    id: 'upscaler', title: 'Image Upscaler', icon: ArrowUpCircle, 
    desc: 'Upscale low-resolution images to 2K/4K ultra HD in batch.', 
    color: 'from-[var(--accent-primary)] to-[var(--accent-secondary)]',
    demoBefore: '/demo/upscale_before.jpg',
    demoAfter: '/demo/upscale_after.jpg',
  },
  { 
    id: 'video-edit', title: 'AI Video Editor', icon: Video, 
    desc: 'Stylize, edit, or transform existing videos using AI.', 
    color: 'from-[var(--accent-primary)] to-[var(--accent-secondary)]',
    demoBefore: '/demo-assets/video-preview.mp4',
    demoAfter: '/demo-assets/generated-talking.mp4',
  },
  { 
    id: 'batch-face-swap', title: 'Batch Adult Face-Swap Studio', icon: ArrowLeftRight, 
    desc: 'Upload 10-20 target photosets/poses at once to swap your persona\'s face in bulk.', 
    color: 'from-[var(--accent-primary)] to-[var(--accent-secondary)]',
    demoBefore: '/demo/faceswap_before.png',
    demoAfter: '/demo/faceswap_after.png',
  },
  { 
    id: 'inpaint', title: 'AI Inpaint Brush Studio', icon: Wand2, 
    desc: 'Paint over any region with the brush and describe what to replace, add, or edit.', 
    color: 'from-[var(--accent-primary)] to-[var(--accent-secondary)]',
    demoBefore: '/demo/inpaint_before.jpg',
    demoAfter: '/demo/inpaint_after.jpg',
  },
  { 
    id: 'batch-edit', title: 'Batch Isolator & Enhancer', icon: Box, 
    desc: 'Upload 8-12 photos at once to extract, isolate, and enhance subjects in parallel.', 
    color: 'from-[var(--accent-primary)] to-[var(--accent-secondary)]',
    demoBefore: '/demo/batch_before.jpg',
    demoAfter: '/demo/batch_after.jpg',
  },
  { 
    id: '3d-studio', title: '3D Asset Studio', icon: Box, 
    desc: 'Generate textured 3D GLB meshes and game assets from text or photo.', 
    color: 'from-[var(--accent-primary)] to-[var(--accent-secondary)]',
    demoBefore: '/demo/threed_before.jpg',
    demoAfter: '/demo/threed_after.jpg',
  },
] as const;

const HORIZONTAL_POSITIONS = [
  { id: 1,  label: 'Front',       row: 0, col: 1 },
  { id: 2,  label: 'FR',           row: 0, col: 2 },
  { id: 3,  label: 'Right',        row: 1, col: 2 },
  { id: 4,  label: 'BR',           row: 2, col: 2 },
  { id: 5,  label: 'Back',         row: 2, col: 1 },
  { id: 6,  label: 'BL',           row: 2, col: 0 },
  { id: 7,  label: 'Left',         row: 1, col: 0 },
  { id: 8,  label: 'FL',           row: 0, col: 0 },
];

const VERTICAL_POSITIONS = [
  { id: 0, label: "Bird's Eye" },
  { id: 1, label: 'High Angle'  },
  { id: 2, label: 'Eye Level'   },
  { id: 3, label: 'Low Angle'   },
];

const DISTANCE_OPTIONS = [
  { id: 0,  label: 'Close-Up'     },
  { id: 1,  label: 'Medium Shot'  },
  { id: 2,  label: 'Wide Shot'    },
];

export default function AIToolsView({ toolMedia, marketing = [], marketingRecent = [], onMarketing, persona, personas, onSelectPersona, nav, initialTool, billingInfo, onToolOpenChange }: AIToolsViewProps) {
  const [activeTool, setActiveTool] = useState<ToolType>(null);
  const brief = useAgentBrief(initialTool || '');
  useEffect(() => { onToolOpenChange?.(!!activeTool); }, [activeTool, onToolOpenChange]);
  const [filter, changeFilter] = useState('All');
  const [desk, setDesk] = useState('');

  const returnTo = useRef('');
  useEffect(() => {
    if (!returnTo.current || activeTool || desk) return;
    const button = document.querySelector<HTMLButtonElement>(`[data-tool="${returnTo.current}"]`);
    button?.focus({preventScroll:true});
    button?.scrollIntoView({block:'nearest'});
    returnTo.current = '';
  },[activeTool, desk]);
  const [favoriteTools, setFavoriteTools] = useState<string[]>(() => {
    try { return restoreToolList(JSON.parse(accountLocalStorage.getItem('ai_toolbox_favorites') || '[]')); } catch { return []; }
  });
  const [recentTools, setRecentTools] = useState<string[]>(() => {
    try { return restoreToolList(JSON.parse(accountLocalStorage.getItem('ai_toolbox_recent') || '[]')); } catch { return []; }
  });

  // Deep links and directory clicks must enter the same desk, modal, studio or editor.
  const opened = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (opened.current === initialTool) return;
    opened.current = initialTool;
    setDesk('');
    setActiveTool(null);
    if (initialTool) openTool(initialTool, true);
  }, [initialTool]);

  const openTool = (toolId: string, direct=false) => {
    const navigate=direct?nav.replace:nav.push;
    if (toolId) {
      // Navigating into a sound app can unmount the directory before a state updater runs.
      const cardId = soundCardId(toolId);
      const next = [cardId, ...recentTools.filter(id => id !== cardId)].slice(0, 6);
      setRecentTools(next);
      try { accountLocalStorage.setItem('ai_toolbox_recent', JSON.stringify(next)); }
      catch { /* Keep the tool usable when browser storage is full. */ }
    }
    const sound = soundDestination(toolId);
    if (sound) return navigate({ view: 'create', subView: 'voice', params: { voiceTool: sound } });
    if (toolId === 'conversation' || toolId === 'call-reel') {
      returnTo.current = toolId;
      return setActiveTool(toolId);
    }
    if (toolId === 'lip-sync') return navigate({
      view: 'create', subView: 'talking-avatar',
      params: { brief: { kind: 'talking-avatar', initialTool: 'lip-sync', title: 'Lip-sync video', description: 'Replace dialogue', prompt: '' } },
    });
    if (toolId === 'join') return navigate({view:'create', subView:'stitcher'});
    if (toolId === 'extend-video') return navigate({view:'create', subView:'video', params:{brief:{kind:'video',initialTool:'extend-video',title:'Extend a video',description:'Continue an existing clip',prompt:''}}});
    if (toolId==='video-skin'||toolId==='video-repair'||toolId==='video-retake' || labIds.includes(toolId) || deskIds.includes(toolId)) { returnTo.current = toolId; return setDesk(toolId); }
    if (marketing.some(tool => tool.id === toolId)) return onMarketing?.(toolId);
    const modal = new Map([
      ['batch-edit', setShowBatchEditor], ['time', setShowTimeMachine], ['headshot', setShowHeadshot], ['hair', setShowHairstyle],
      ['voice', setShowVoiceStudio], ['talk', setShowTalkingHead], ['motion', setShowMotionControl], ['story', setShowStoryChain],
    ]).get(toolId);
    if (modal) return modal(true);
    returnTo.current = toolId;
    setActiveTool(TOOLS.find(tool => tool.id === toolId)?.id ?? null);
  };

  const toggleFavoriteTool = (toolId: string) => {
    setFavoriteTools(previous => {
      const next = previous.includes(toolId) ? previous.filter(id => id !== toolId) : [...previous, toolId];
      accountLocalStorage.setItem('ai_toolbox_favorites', JSON.stringify(next));
      return next;
    });
  };

  const [toolCategory, setToolCategory] = useState<'editor' | 'studios'>('editor');
  
  // Batch processing interfaces & states
  interface BatchItem {
    id: string;
    file?: File;
    previewUrl: string;
    status: 'idle' | 'processing' | 'done' | 'failed';
    resultUrl?: string;
    error?: string;
  }
  const [batchItems, setBatchItems] = useState<BatchItem[]>([]);
  const [skinArea,setSkinArea]=useState<SkinArea>('Face & body');
  const [portraitStrength, setPortraitStrength] = useState(0.68);
  const [batchEnhancementStrength, setBatchEnhancementStrength] = useState<number>(0.75); // 0 to 1
  const [batchUpscaleResolution, setBatchUpscaleResolution] = useState<string>(/\b2k\b/i.test(brief?.prompt || '')?'2k':'4k'); // '2k' | '4k'
  const batchFileInputRef = useRef<HTMLInputElement>(null);
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);
  
  // Shared Editor State with Auto-Persistence across sleep/lid close
  const [sourceImage, setSourceImage] = useState<string | null>(() => {
    try { return accountSessionStorage.getItem('ai_toolbox_source_image') || accountLocalStorage.getItem('ai_toolbox_source_image'); } catch { return null; }
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [resultImage, setResultImage] = useState<string | null>(() => {
    try { return accountSessionStorage.getItem('ai_toolbox_result_image') || accountLocalStorage.getItem('ai_toolbox_result_image'); } catch { return null; }
  });
  const [resultHistory, setResultHistory] = useState<{ imageUrl: string; timestamp: number; tool: string }[]>(() => {
    try {
      const saved = accountSessionStorage.getItem('ai_toolbox_result_history') || accountLocalStorage.getItem('ai_toolbox_result_history');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [editModels, setEditModels] = useState<ModelInfo[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>('auto');
  const [upscaleModels, setUpscaleModels] = useState<ModelInfo[]>([]);
  const [isUpscaling, setIsUpscaling] = useState(false);
  const [autoCaption, setAutoCaption] = useState<string | null>(null);
  const [captionCopied, setCaptionCopied] = useState(false);
  const [autoModelReason, setAutoModelReason] = useState('');
  const [showTemplates, setShowTemplates] = useState(false);
  const mode=useMode();
  const [savedPrompts, setSavedPrompts] = useState<{ label: string; prompt: string; tool: string }[]>(() => {
    try {
      const saved = accountLocalStorage.getItem('ai_tools_saved_prompts');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [customPromptOverride, setCustomPromptOverride] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // Tool Specific States
  const [morphValue, setMorphValue] = useState<number>(0); // -100 to 100
  const [muscleLevel, setMuscleLevel] = useState<'lean' | 'athletic' | 'bodybuilder'>('lean');
  const [teleportLoc, setTeleportLoc] = useState(brief?.appId==='teleport' && brief.prompt || 'Paris, Eiffel Tower');
  const [teleportPreset, setTeleportPreset] = useState('Paris, Eiffel Tower');
  const [inkDesc, setInkDesc] = useState(brief?.appId==='ink'?brief.prompt:'');
  const [inkPlacement, setInkPlacement] = useState('Left Arm');
  const [showInkSuggestions, setShowInkSuggestions] = useState(false);
  const [canvasDir, setCanvasDir] = useState('Extend Downward');
  const [outpaintDirections, setOutpaintDirections] = useState<string[]>(['down']);
  const [outpaintZoomScale, setOutpaintZoomScale] = useState<number>(50);

  // Face Swap specific state with Auto-Persistence
  const [faceSwapFaceImage, setFaceSwapFaceImage] = useState<string | null>(() => {
    try { return accountLocalStorage.getItem('ai_toolbox_face_image'); } catch { return null; }
  });
  const [swapMode, setSwapMode] = useState<'face' | 'head' | 'body'>('face');
  const [loadingEditors,setLoadingEditors]=useState(true);
  const [useSpecialist, setUseSpecialist] = useState(false);
  const faceEditor = swapMode === 'face' && !mode.adult
    ? automatic('face-reference',mode,true,editModels) : '';
  const wantsFaceEditor = activeTool==='face-swap' && swapMode==='face' && !mode.adult;
  const faceEditorMissing = wantsFaceEditor && !useSpecialist && !faceEditor;
  const referenceSwap = !!faceEditor && !useSpecialist;
  const [focus,setFocus]=useState<FaceFocus>();
  const [faces,setFaces]=useState<FaceFocus[]>([]);
  const [scanning,setScanning]=useState(false);
  const detectTarget=wantsFaceEditor && !useSpecialist ? sourceImage : null;
  useEffect(()=>{
    setFocus(undefined);
    setFaces([]);
    setScanning(!!detectTarget);
    if(!detectTarget)return;
    let live=true;
    const timer=setTimeout(()=>{live=false;setScanning(false)},8000);
    import('../components/detectFaceFocus').then(m=>m.locateFaces(detectTarget)).then(found=>{
      if(!live)return;
      setFaces(found);
      if(found.length===1)setFocus(found[0]);
    }).catch(()=>{/* Manual focus remains available offline or without CORS. */})
      .finally(()=>{clearTimeout(timer);if(live)setScanning(false)});
    return ()=>{live=false;clearTimeout(timer)};
  },[detectTarget]);
  const needsFaceChoice=!!detectTarget && faces.length>1 && !focus;
  const blockFaceEdit=faceEditorMissing || (!!detectTarget && scanning) || needsFaceChoice;
  const faceFileInputRef = useRef<HTMLInputElement>(null);

  // Camera Angles specific state
  const [angleSourceImage, setAngleSourceImage] = useState<string | null>(null);
  const [angleSourceImageName, setAngleSourceImageName] = useState<string | null>(null);
  const [angleSourceType, setAngleSourceType] = useState<'persona' | 'custom'>('custom');
  const angleFileInputRef = useRef<HTMLInputElement>(null);
  const [angleHorizontal, setAngleHorizontal] = useState(1);
  const [angleVertical, setAngleVertical] = useState(2);
  const [angleDistance, setAngleDistance] = useState(1);
  const [angleModel, setAngleModel] = useState('angle-qwen-multiple');
  const [angleModels, setAngleModels] = useState<ModelInfo[]>([]);
  const [angleResult, setAngleResult] = useState<{ imageUrl: string; model: string } | null>(null);
  const [angleGenerating, setAngleGenerating] = useState(false);
  const [angleSaved, setAngleSaved] = useState(false);

  // Virtual Try-On specific state with Auto-Persistence
  const [wornGarment,setWornGarment]=useState(true);
  const [tryOnMode, setTryOnMode] = useState<'single' | 'multiple'>(() => {
    try { return (accountLocalStorage.getItem('ai_toolbox_tryon_mode') as any) || 'single'; } catch { return 'single'; }
  });
  const [garmentImage, setGarmentImage] = useState<string | null>(() => {
    try { return accountLocalStorage.getItem('ai_toolbox_garment_image'); } catch { return null; }
  });
  const [garmentImages, setGarmentImages] = useState<string[]>(() => {
    try {
      const saved = accountLocalStorage.getItem('ai_toolbox_garment_images');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [garmentDescription, setGarmentDescription] = useState<string>(() => {
    try { return accountLocalStorage.getItem('ai_toolbox_garment_desc') || ''; } catch { return ''; }
  });
  const garmentFileInputRef = useRef<HTMLInputElement>(null);

  // Auto-Persistence Sync Effects
  useEffect(() => {
    try {
      if (sourceImage) {
        accountSessionStorage.setItem('ai_toolbox_source_image', sourceImage);
        accountLocalStorage.setItem('ai_toolbox_source_image', sourceImage);
      } else {
        accountSessionStorage.removeItem('ai_toolbox_source_image');
        accountLocalStorage.removeItem('ai_toolbox_source_image');
      }
    } catch {}
  }, [sourceImage]);

  useEffect(() => {
    try {
      if (resultImage) {
        accountSessionStorage.setItem('ai_toolbox_result_image', resultImage);
        accountLocalStorage.setItem('ai_toolbox_result_image', resultImage);
      } else {
        accountSessionStorage.removeItem('ai_toolbox_result_image');
        accountLocalStorage.removeItem('ai_toolbox_result_image');
      }
    } catch {}
  }, [resultImage]);

  useEffect(() => {
    try {
      if (resultHistory.length > 0) {
        const payload = JSON.stringify(resultHistory.slice(0, 20));
        accountSessionStorage.setItem('ai_toolbox_result_history', payload);
        accountLocalStorage.setItem('ai_toolbox_result_history', payload);
      }
    } catch {}
  }, [resultHistory]);

  useEffect(() => {
    try {
      accountLocalStorage.setItem('ai_toolbox_tryon_mode', tryOnMode);
      if (garmentImage) accountLocalStorage.setItem('ai_toolbox_garment_image', garmentImage);
      else accountLocalStorage.removeItem('ai_toolbox_garment_image');
      if (garmentImages.length > 0) accountLocalStorage.setItem('ai_toolbox_garment_images', JSON.stringify(garmentImages));
      else accountLocalStorage.removeItem('ai_toolbox_garment_images');
      accountLocalStorage.setItem('ai_toolbox_garment_desc', garmentDescription);
    } catch {}
  }, [tryOnMode, garmentImage, garmentImages, garmentDescription]);

  useEffect(() => {
    try {
      if (faceSwapFaceImage) accountLocalStorage.setItem('ai_toolbox_face_image', faceSwapFaceImage);
      else accountLocalStorage.removeItem('ai_toolbox_face_image');
    } catch {}
  }, [faceSwapFaceImage]);

  // Asset Picker Modal State
  const [isAssetPickerOpen, setIsAssetPickerOpen] = useState(false);
  const [assetPickerCallback, setAssetPickerCallback] = useState<((url: string) => void) | null>(null);
  const [assetPickerTitle, setAssetPickerTitle] = useState('Select from Asset Library');
  const [assetPickerMediaType, setAssetPickerMediaType] = useState<'image' | 'video' | 'audio' | 'all'>('image');

  const openAssetPicker = (onSelect: (url: string) => void, title = 'Select from Asset Library', mediaType: 'image' | 'video' | 'audio' | 'all' = 'image') => {
    setAssetPickerCallback(() => onSelect);
    setAssetPickerTitle(title);
    setAssetPickerMediaType(mediaType);
    setIsAssetPickerOpen(true);
  };

  // Video Editor specific state
  const [editProgress,setEditProgress]=useState('');
  const [enhanced,setEnhanced]=useState(false);
  const [editSeconds,setEditSeconds]=useState(0);
  const [sourceVideo, setSourceVideo] = useState<string | null>(null);
  const [sourceVideoName, setSourceVideoName] = useState<string | null>(null);
  const [videoModels, setVideoModels] = useState<ModelInfo[]>([]);
  const [videoOverride,setSelectedVideoModel]=useState('');
  const selectedVideoModel=videoOverride||videoEditor(videoModels,mode)?.id||videoModels[0]?.id||'';
  const [editStrength, setEditStrength] = useState<number>(0.7);
  const [videoPrompt, setVideoPrompt] = useState<string>(brief?.appId==='video-edit' ? brief.prompt : '');
  const videoInputRef = useRef<HTMLInputElement>(null);

  // Voice Studio & Talking Head overlays
  const [showVoiceStudio, setShowVoiceStudio] = useState(false);
  const [showTalkingHead, setShowTalkingHead] = useState(false);
  const [showStoryChain, setShowStoryChain] = useState(false);
  const [showHeadshot, setShowHeadshot] = useState(false);
  const [showBatchEditor,setShowBatchEditor]=useState(false);
  const [showTimeMachine, setShowTimeMachine] = useState(false);
  const [showHairstyle, setShowHairstyle] = useState(false);
  const [showMotionControl, setShowMotionControl] = useState(false);
  const [showVirtualTryOn, setShowVirtualTryOn] = useState(false);
  const [talkingHeadAudio, setTalkingHeadAudio] = useState<string | undefined>(undefined);
  const [talkingHeadScript, setTalkingHeadScript] = useState<string | undefined>(brief?.appId==='talk'?brief.prompt:undefined);

  // Paint Masking States
  const [paintMaskEnabled, setPaintMaskEnabled] = useState(false);
  const [brushSize, setBrushSize] = useState(25);
  const [isDrawing, setIsDrawing] = useState(false);
  const [canvasHistory, setCanvasHistory] = useState<string[]>([]);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const [mousePos, setMousePos] = useState({ x: -100, y: -100 });
  const [showBrushCursor, setShowBrushCursor] = useState(false);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const lastX = useRef(0);
  const lastY = useRef(0);

  const updateCanvasSize = useCallback(() => {
    if (imageRef.current) {
      const rect = imageRef.current.getBoundingClientRect();
      setCanvasSize({ width: rect.width, height: rect.height });
    }
  }, []);

  useEffect(() => {
    if (sourceImage && paintMaskEnabled) {
      const timer = setTimeout(() => {
        updateCanvasSize();
      }, 100);
      window.addEventListener('resize', updateCanvasSize);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('resize', updateCanvasSize);
      };
    } else {
      setPaintMaskEnabled(false);
    }
  }, [sourceImage, paintMaskEnabled, updateCanvasSize]);

  useEffect(() => {
    const canvas = maskCanvasRef.current;
    if (canvas && canvasSize.width && canvasSize.height) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvasSize.width, canvasSize.height);
        setCanvasHistory([canvas.toDataURL()]);
      }
    }
  }, [canvasSize]);

  const getEventCoords = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>,
    canvas: HTMLCanvasElement
  ) => {
    const rect = canvas.getBoundingClientRect();
    if ('touches' in e) {
      if (e.touches.length === 0) return { x: 0, y: 0 };
      return {
        x: e.touches[0].clientX - rect.left,
        y: e.touches[0].clientY - rect.top,
      };
    }
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = maskCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    setIsDrawing(true);
    const coords = getEventCoords(e, canvas);
    lastX.current = coords.x;
    lastY.current = coords.y;

    ctx.beginPath();
    ctx.arc(coords.x, coords.y, brushSize / 2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(231,196,119, 0.6)';
    ctx.globalCompositeOperation = 'source-over';
    ctx.fill();
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = maskCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const coords = getEventCoords(e, canvas);

    ctx.beginPath();
    ctx.moveTo(lastX.current, lastY.current);
    ctx.lineTo(coords.x, coords.y);
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(231,196,119, 0.6)';
    ctx.globalCompositeOperation = 'source-over';
    ctx.stroke();

    lastX.current = coords.x;
    lastY.current = coords.y;
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    const canvas = maskCanvasRef.current;
    if (canvas) {
      setCanvasHistory(prev => [...prev.slice(-19), canvas.toDataURL()]);
    }
  };

  const handleUndo = () => {
    if (canvasHistory.length <= 1) return;
    const prevHistory = canvasHistory.slice(0, -1);
    setCanvasHistory(prevHistory);
    const lastState = prevHistory[prevHistory.length - 1];

    const canvas = maskCanvasRef.current;
    if (canvas && lastState) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const img = new Image();
        img.onload = () => {
          ctx.globalCompositeOperation = 'source-over';
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0);
        };
        img.src = lastState;
      }
    }
  };

  const handleClearMask = () => {
    const canvas = maskCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        setCanvasHistory([canvas.toDataURL()]);
      }
    }
  };

  const generateOpenAIMask = (): string | null => {
    const visibleCanvas = maskCanvasRef.current;
    if (!visibleCanvas) return null;
    const offscreen = document.createElement('canvas');
    offscreen.width = visibleCanvas.width;
    offscreen.height = visibleCanvas.height;
    const octx = offscreen.getContext('2d');
    if (!octx) return null;
    octx.fillStyle = '#000000';
    octx.fillRect(0, 0, offscreen.width, offscreen.height);
    octx.globalCompositeOperation = 'destination-out';
    octx.drawImage(visibleCanvas, 0, 0);
    return offscreen.toDataURL('image/png');
  };

  async function loadEditors(){
    setLoadingEditors(true);
    try{setEditModels(await fetchEditModels())}
    catch{setEditModels([])}
    finally{setLoadingEditors(false)}
  }

  useEffect(() => {
    loadEditors();
    fetchUpscaleModels().then(models => {
      setUpscaleModels(models);
    });
    fetchVideoModels().then(models => {
      const v2vModels = models.filter(m => m.id.startsWith('wavespeed-v2v:'));
      setVideoModels(v2vModels);

    });
    fetchAngleModels().then(models => {
      setAngleModels(models);
      if (models.length > 0) {
        setAngleModel(current => models.some(model => model.id === current) ? current : models[0].id);
      }
    });
  }, []);

  const applyButton = useRef<HTMLButtonElement>(null);
  // Keyboard shortcuts: ⌘Enter to execute, Esc to close
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
      
      if (e.key === 'Escape' && activeTool) {
        setActiveTool(null);
        setSourceImage(null);
        setResultImage(null);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && activeTool && sourceImage && !isProcessing) {
        e.preventDefault();
        applyButton.current?.click();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [activeTool, sourceImage, isProcessing]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const b64 = await processImageFile(file);
      setSourceImage(b64);
      setResultImage(null);
    } catch (err) {
      toast.error('Failed to process image');
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const b64 = await processImageFile(file);
      setSourceImage(b64);
      setResultImage(null);
    } catch {
      toast.error('Failed to process dropped image');
    }
  };

  const getToolPrompt = () => {
    switch (activeTool) {
      case 'beautify': return 'Natural beauty refinement. Subtly soften the skin texture to remove blemishes and soften under-eye areas. Keep the original framing, padding, eyelash detail, lip texture and nose contours. No crop or zoom. CRITICAL: Maintain 100% of the original facial structure, bone structure, and identity. Do NOT change the shape of the eyes, lips, or overall face. Keep the person EXACTLY the same, just with a clean skin polish.';
      case 'morph':
      case 'muscle':
        return bodyDirection(activeTool,morphValue,muscleLevel);
      case 'ink': return tattooDirection(inkDesc,inkPlacement);
      case 'teleport': return locationPrompt(teleportLoc);
      case 'canvas':
        return 'Complete all empty space around the photograph to the edges of the square. Continue the original scene, perspective, lighting, hair and anatomy seamlessly beyond its boundaries. Keep the existing photograph in exactly its current position and scale. No borders, repeated subjects or text.';
      default: return '';
    }
  };

  const getAutoModel = (prompt: string) => {
    if (editModels.length === 0) return '';
    const id=automatic(activeTool||'edit',mode,true,editModels,paintMaskEnabled);
    if(!id)toast.error('No compatible model is available. Choose a manual model.');
    setAutoModelReason(routeLabel(id));
    return id;
  };

  const localRetouch = activeTool === 'skin-enhancer' || (activeTool === 'beautify' && !paintMaskEnabled);
  const handleExecute = async () => {
    if (!sourceImage || !activeTool || (!selectedModel && selectedModel !== 'auto')) return;
    const prompt = getToolPrompt();
    const onDevice = localRetouch && selectedModel === 'auto';
    const modelToUse = onDevice ? 'auto' : activeTool==='canvas' ? fillId : selectedModel === 'auto' ? getAutoModel(prompt) : selectedModel;
    if (!modelToUse) return;

    setIsProcessing(true);
    
    try {
      const maskImage = paintMaskEnabled ? (generateOpenAIMask() || undefined) : undefined;
      if (activeTool==='morph' && morphValue===0) return toast.error('Move the slider to choose a shape change.');
      if (activeTool==='canvas' && !outpaintDirections.length) return toast.error('Choose an edge or Zoom out.');
      const frame:PhotoFrame|undefined = activeTool==='canvas'
        ? {kind:'extend',directions:outpaintDirections,zoom:outpaintZoomScale}
        : activeTool==='beautify'||activeTool==='morph'||activeTool==='muscle'||activeTool==='ink' ? {kind:'body'} : undefined;
      const data = onDevice
        ? {imageUrl: await (await import('../components/skinFilter')).retouchPhoto(sourceImage,'Face',portraitStrength,true)}
        : await editImageJob(persona.id,sourceImage,prompt,modelToUse,undefined,maskImage,undefined,frame,activeTool==='teleport'?'location':undefined);
      if(onDevice)data.imageUrl=await checkedImage(data.imageUrl,{reference:sourceImage,mode:'review'});
      setResultImage(data.imageUrl);
      setResultHistory(prev => [...prev, { imageUrl: data.imageUrl, timestamp: Date.now(), tool: activeTool || '' }]);
      // Generate auto-caption
      const caption = generatePersonaContent(persona, { day: 1, type: activeTool || '', hook: `${TOOLS.find(t => t.id === activeTool)?.title} transformation`, angle: prompt.slice(0, 60), cta: '' }, persona.platform || 'Instagram', 'Short Caption');
      setAutoCaption(caption);
      toast(t => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg overflow-hidden shrink-0 border border-white/10"><img src={data.imageUrl} className="w-full h-full object-cover" alt="" /></div>
          <div><p className="font-bold text-sm">{TOOLS.find(t2 => t2.id === activeTool)?.title} complete!</p><p className="text-xs text-gray-400">Caption generated • Ready to save</p></div>
        </div>
      ), { duration: 4000 });
    } catch (err: any) {
      const errorMsg = err.message || '';
      if (errorMsg.toLowerCase().includes('content filter') || errorMsg.toLowerCase().includes('nsfw')) {
        const uncensoredModel = editModels.find(m => m.nsfw);
        if (uncensoredModel) {
          toast('Sensitive content detected. Rerouting to uncensored model...', { icon: '⚠️', duration: 4000 });
          try {
            const retryData = await editImage(sourceImage, prompt, uncensoredModel.id);
            setResultImage(retryData.imageUrl);
            setResultHistory(prev => [...prev, { imageUrl: retryData.imageUrl, timestamp: Date.now(), tool: activeTool || '' }]);
            toast.success(`${TOOLS.find(t => t.id === activeTool)?.title} complete (Fallback)!`);
          } catch (retryErr: any) {
            toast.error(retryErr.message || 'Processing failed on fallback model');
          }
        } else {
          toast.error(errorMsg || 'Processing failed');
        }
      } else {
        toast.error(errorMsg || 'Processing failed');
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFaceSwapExecute = async () => {
    if (!sourceImage || !faceSwapFaceImage || blockFaceEdit) return;
    setIsProcessing(true);
    try {
      const donor = referenceSwap
        ? await portraitReference(faceSwapFaceImage, async src => {
            const {prepareDonor}=await import('../components/detectFaceFocus');
            return prepareDonor(src);
          })
        : faceSwapFaceImage;
      const data = referenceSwap
        ? await editImageJob(undefined,sourceImage,focus?focusedFaceEdit:faceEdit,faceEditor,donor,undefined,focus?'1:1':undefined,focus,'face-only')
        : await faceSwap(sourceImage, faceSwapFaceImage, true, swapMode);
      setResultImage(data.imageUrl);
      setResultHistory(prev => [...prev, { imageUrl: data.imageUrl, timestamp: Date.now(), tool: 'face-swap' }]);
      toast('Review the face against the reference before saving.');
    } catch (err: any) {
      toast.error(err.message || 'Swap failed');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleBgRemoveExecute = async () => {
    if (!sourceImage) return;
    setIsProcessing(true);
    try {
      const data = await removeBackground(sourceImage);
      setResultImage(data.imageUrl);
      setResultHistory(prev => [...prev, { imageUrl: data.imageUrl, timestamp: Date.now(), tool: 'bg-remover' }]);
      toast.success('Background removed!');
    } catch (err: any) {
      toast.error(err.message || 'BG removal failed');
    } finally {
      setIsProcessing(false);
    }
  };

  const outfitEditor = wornGarment || (!mode.adult && mode.quality === 'balanced')
    ? automatic('worn-garment', mode, true, editModels) : '';

  const handleVirtualTryOnExecute = async () => {
    if (!sourceImage) return;
    const outfits = tryOnMode === 'multiple' ? garmentImages : garmentImage ? [garmentImage] : [];
    if (!outfits.length || isProcessing) return;
    if (wornGarment && !outfitEditor) return toast.error('No compatible reference editor available.');
    const prompt = outfitDirection(wornGarment,garmentDescription);
    setIsProcessing(true);
    let completed = 0;
    try {
      for (const outfit of outfits) {
        if (outfits.length > 1) toast.loading(`Processing outfit ${completed+1} of ${outfits.length}…`, {id:'tryon-batch'});
        const data = outfitEditor
          ? await editImageJob(persona.id,sourceImage,prompt,outfitEditor,outfit,undefined,undefined,{kind:'body'})
          : await virtualTryOn(sourceImage,outfit,garmentDescription || undefined);
        setResultImage(data.imageUrl);
        setResultHistory(prev => [...prev, { imageUrl:data.imageUrl, timestamp:Date.now(), tool:'virtual-tryon' }]);
        completed++;
      }
      toast.dismiss('tryon-batch');
      toast.success('Virtual try-on complete!');
    } catch (err: any) {
      toast.dismiss('tryon-batch');
      toast.error((completed ? completed+' completed. ' : '') + (err.message || 'Try-on failed'));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {loadVideo(e.target.files?.[0]); e.target.value='';};
  const loadVideo = (file?:File) => {
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      return toast.error('Please upload a valid video file');
    }
    setSourceVideoName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      setSourceVideo(ev.target?.result as string);
      setResultImage(null);
    };
    reader.readAsDataURL(file);
  };

  const clearVideoObstruction = async () => {
    if(!sourceVideo||isProcessing)return;
    setIsProcessing(true);
    setEditProgress('Checking for obstructions…');
    try {
      const {clearObstruction}=await import('../components/obstructionRepair');
      const {loadClip,encodeVideo}=await import('../services/segmentEdits');
      const result=await clearObstruction(await loadClip(sourceVideo),n=>setEditProgress('Repairing frames… '+Math.round(n*100)+'%'));
      const imageUrl=await encodeVideo(result);
      setResultImage(imageUrl);
      setResultHistory(prev=>[...prev,{imageUrl,timestamp:Date.now(),tool:'video-edit'}]);
      toast.success('Review the repaired clip before saving.');
    } catch(error) {
      toast.error(error instanceof Error?error.message:'Could not repair this video.');
    } finally {
      setIsProcessing(false);
      setEditProgress('');
    }
  };

  const handleVideoEditExecute = async () => {
    if (!sourceVideo || !selectedVideoModel) return;
    setIsProcessing(true);
    try {
      setEditProgress('Checking video…');
      const {studioVideoJob}=await import('../services/mediaJobService');
      const data=await studioVideoJob(persona?.id,{
        personaClientId: persona?.id,
        prompt: videoPrompt || 'Stylize video',
        modelId: selectedVideoModel,
        sourceVideo: sourceVideo,
        strength: editStrength,
      enhanced},setEditProgress);
      setResultImage(data.videoUrl);
      setResultHistory(prev => [...prev, { imageUrl: data.videoUrl, timestamp: Date.now(), tool: 'video-edit' }]);
      toast.success('Video edit complete!');
    } catch (err: any) {
      toast.error(err.message || 'Video editing failed');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleBatchFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    
    addBatch(Array.from(files));
    e.target.value = '';
  };
  const addBatch = (files:File[]) => {
    const newItems: BatchItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      newItems.push({
        id: `batch-${Math.random().toString(36).substring(2, 9)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        status: 'idle'
      });
    }
    setBatchItems(prev => [...prev, ...newItems]);
  };

  useEffect(()=>{
    if (!brief?.files.length) return;
    const images = brief.files.filter(file=>file.type.startsWith('image/'));
    let current = true;
    const timer = setTimeout(()=>{
      if (brief.appId==='video-edit') loadVideo(brief.files.find(file=>file.type.startsWith('video/')));
      else if (['skin-enhancer','upscaler'].includes(brief.appId)) addBatch(images);
      else if (images.length && ['beautify','bg-remover','face-swap','virtual-tryon','muscle','morph','ink','teleport','canvas','camera-angles'].includes(brief.appId)) {
        setSourceImage(null);
        setResultImage(null);
        void processImageFile(images[0]).then(source=>{if(current)setSourceImage(source);})
          .catch(()=>{if(current)toast.error('Could not read the attached image. Choose another photo.');});
      }
    },0);
    return ()=>{current=false;clearTimeout(timer);};
  },[brief]);

  const pendingBatch = batchItems.filter(item => item.status === 'idle' || item.status === 'failed');
  const handleBatchExecute = async () => {
    if (pendingBatch.length === 0 || isBatchProcessing) return;
    const itemsToProcess = pendingBatch;
    if (!itemsToProcess.length) return;
    setIsBatchProcessing(true);
    let completed = 0;
    setBatchItems(prev => prev.map(item => {
      if (item.status === 'idle' || item.status === 'failed') {
        return { ...item, status: 'processing', error: undefined };
      }
      return item;
    }));

    for (const item of itemsToProcess) {
      setBatchItems(prev => prev.map(x => x.id === item.id ? { ...x, status: 'processing' } : x));

      try {
        const base64Data = item.file
          ? await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result as string);
              reader.onerror = (err) => reject(err);
              reader.readAsDataURL(item.file!);
            })
          : item.previewUrl;

        let resultUrl = '';
        if (activeTool === 'upscaler') {
          const upscaleModel = upscaleId;
          const res = await upscaleImage(base64Data, upscaleModel, batchUpscaleResolution);
          resultUrl = res.imageUrl;
        } else if (selectedModel === 'auto') {
          resultUrl = await (await import('../components/skinFilter')).retouchPhoto(base64Data,skinArea,batchEnhancementStrength);
          resultUrl=await checkedImage(resultUrl,{reference:base64Data,mode:'review'});
        } else {
          const beautifyPrompt = skinPrompt(skinArea,batchEnhancementStrength);
          const res = await editImageJob(persona.id,base64Data,beautifyPrompt,selectedModel,undefined,undefined,undefined,{kind:'body'});
          resultUrl = res.imageUrl;
        }

        if (!resultUrl) throw new Error('No image returned');
        completed++;
        setBatchItems(prev => prev.map(x => x.id === item.id ? { ...x, status: 'done', resultUrl } : x));
      } catch (err: any) {
        console.error('Batch item execution error:', err);
        setBatchItems(prev => prev.map(x => x.id === item.id ? { ...x, status: 'failed', error: err.message || 'Error' } : x));
      }
    }
    
    setIsBatchProcessing(false);
    const summary = `${completed} of ${itemsToProcess.length} images processed.`;
    if (completed === itemsToProcess.length) toast.success(summary);
    else toast.error(summary + ' Retry failed images below.');
  };

  const saveBatchToLibrary = async () => {
    const finishedItems = batchItems.filter(item => item.status === 'done' && item.resultUrl);
    if (finishedItems.length === 0) {
      toast.error('No successfully processed images to save.');
      return;
    }

    try {
      const newMediaEntries = finishedItems.map((item, idx) => ({
        id: `img-${Date.now()}-${idx}`,
        url: item.resultUrl!,
        prompt: activeTool === 'upscaler' ? 'Upscaled Image' : 'Skin Enhanced Image',
        timestamp: Date.now(),
        model: activeTool === 'upscaler' ? (upscaleId) : selectedModel,
        mediaType: 'image' as const,
      }));

      if (persona && persona.id && persona.id !== 'none') {
        const updatedPersona = {
          ...persona,
          visualLibrary: [...(persona.visualLibrary || []), ...newMediaEntries]
        };
        try { await api.updatePersonaInVault(updatedPersona); } catch (e) {}
        for (const media of newMediaEntries) {
          try { await api.images.create(persona.id, media); } catch (e) {}
        }
      }

      try {
        const existing = JSON.parse(accountLocalStorage.getItem('ai_influencer_gallery') || '[]');
        accountLocalStorage.setItem('ai_influencer_gallery', JSON.stringify([...newMediaEntries, ...existing]));
      } catch (e) {}

      toast.success(`Successfully saved ${finishedItems.length} images to Visual Library!`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save batch to library');
    }
  };

  const saveToLibrary = async () => {
    if (!resultImage) return;
    try {
      const isVideo = activeTool === 'video-edit';
      const media = {
        id: `${isVideo ? 'vid' : 'img'}-${Date.now()}`,
        url: resultImage,
        prompt: isVideo ? videoPrompt : getToolPrompt(),
        timestamp: Date.now(),
        model: isVideo ? selectedVideoModel : selectedModel,
        mediaType: isVideo ? ('video' as const) : ('image' as const),
      };
      
      if (persona && persona.id && persona.id !== 'none') {
        const updatedPersona = { ...persona, visualLibrary: [...(persona.visualLibrary || []), media] };
        try { await api.updatePersonaInVault(updatedPersona); } catch (e) { console.warn('Vault update skip:', e); }
        try { await api.images.create(persona.id, media); } catch (e) { console.warn('Image record skip:', e); }
      }

      try {
        const existing = JSON.parse(accountLocalStorage.getItem('ai_influencer_gallery') || '[]');
        accountLocalStorage.setItem('ai_influencer_gallery', JSON.stringify([media, ...existing]));
      } catch (e) {}

      toast.success('Saved to Visual Library!');
    } catch (err: any) {
      console.error('Save to library error:', err);
      toast.error(err?.message || 'Failed to save to library');
    }
  };

  const handleAngleGenerate = async () => {
    const hasPersonaRef = persona && persona.id !== 'none' && persona.referenceImage;
    const resolvedSourceType = hasPersonaRef ? angleSourceType : 'custom';
    const sourceImg = resolvedSourceType === 'persona' ? (persona.referenceImage || null) : (angleSourceImage || null);
    if (!sourceImg) {
      toast.error(resolvedSourceType === 'persona' ? 'Selected persona has no reference image.' : 'Please upload a source image first.');
      return;
    }
    setAngleGenerating(true);
    setAngleResult(null);
    setAngleSaved(false);
    try {
      const data = await generateAngleImage({
        imageBase64: sourceImg,
        modelId: angleModel,
        horizontalAngle: String(angleHorizontal),
        verticalAngle: String(angleVertical),
        distance: String(angleDistance),
      });
      setAngleResult(data);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Angle generation failed.');
    } finally {
      setAngleGenerating(false);
    }
  };

  const handleSaveAngleImage = async () => {
    if (!angleResult?.imageUrl) return;
    try {
      const media = {
        id: `img-${Date.now()}`,
        url: angleResult.imageUrl,
        prompt: `Angle: H:${angleHorizontal} V:${angleVertical} D:${angleDistance}`,
        timestamp: Date.now(),
        model: angleResult.model,
        mediaType: 'image' as const,
      };
      
      if (persona && persona.id && persona.id !== 'none') {
        const updatedPersona = { ...persona, visualLibrary: [...(persona.visualLibrary || []), media] };
        try { await api.updatePersonaInVault(updatedPersona); } catch (e) {}
        try { await api.images.create(persona.id, media); } catch (e) {}
      }

      try {
        const existing = JSON.parse(accountLocalStorage.getItem('ai_influencer_gallery') || '[]');
        accountLocalStorage.setItem('ai_influencer_gallery', JSON.stringify([media, ...existing]));
      } catch (e) {}

      setAngleSaved(true);
      toast.success('Saved to Visual Library!');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save to library');
    }
  };

  const renderAngleToolMode = () => {
    const hasPersonaRef = persona && persona.id !== 'none' && persona.referenceImage;
    const resolvedSourceType = hasPersonaRef ? angleSourceType : 'custom';
    const angleSourceImg = resolvedSourceType === 'persona' ? (persona.referenceImage || null) : (angleSourceImage || null);
    const angleModelOptions = angleModels.length > 0 ? angleModels : ANGLE_MODELS;
    const angleModelInfo = angleModelOptions.find(m => m.id === angleModel);

    const grid: (typeof HORIZONTAL_POSITIONS[0] | null)[][] = [
      [null, null, null],
      [null, null, null],
      [null, null, null],
    ];
    HORIZONTAL_POSITIONS.forEach(p => { grid[p.row][p.col] = p; });

    return (
      <div className="flex-1 flex flex-col h-full overflow-y-auto pr-2 custom-scrollbar pb-20 bg-[var(--bg-base)]">
        {/* Header */}
        <div className="shrink-0 px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between bg-[var(--bg-elevated)]/50 backdrop-blur-md z-10">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => { setActiveTool(null); setAngleSourceImage(null); setAngleSourceImageName(null); setAngleResult(null); }}
              className="p-2 -ml-2 rounded-xl text-[var(--text-secondary)] hover:text-white hover:bg-[var(--bg-overlay)] transition-colors"
            >
              <ChevronLeft size={20} />
            </button>
            <div className="flex items-center gap-3">
               <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[var(--accent-primary)] to-[var(--accent-primary)] flex items-center justify-center text-white">
                  <Camera size={16} />
               </div>
               <div>
                 <h2 className="text-sm font-bold text-white leading-tight">Camera Angles</h2>
                 <p className="text-[10px] text-[var(--text-muted)] mt-0.5">Generate 9-angle identity sheets or adjust camera perspective.</p>
               </div>
            </div>
          </div>
        </div>

        <div className="p-6 max-w-6xl mx-auto w-full">
          <div className="grid grid-cols-1 lg:grid-cols-[440px_1fr] gap-6 items-start">
            {/* Left Controls */}
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-[10px] font-black uppercase tracking-widest text-[var(--text-tertiary)] flex items-center gap-1.5">
                    <Upload className="w-3 h-3" /> Source Image
                  </label>
                  
                  {/* Segmented Source Type Selector */}
                  {persona && persona.id !== 'none' && persona.referenceImage && (
                    <div className="flex bg-[#0F1420]/60 p-0.5 rounded-lg border border-white/5">
                      <button
                        type="button"
                        onClick={() => setAngleSourceType('persona')}
                        className={`px-2 py-0.5 rounded-md text-[9px] font-black transition-all ${
                          angleSourceType === 'persona'
                            ? 'bg-gradient-to-r from-pink-600 to-orange-500 text-white shadow'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Persona
                      </button>
                      <button
                        type="button"
                        onClick={() => setAngleSourceType('custom')}
                        className={`px-2 py-0.5 rounded-md text-[9px] font-black transition-all ${
                          angleSourceType === 'custom'
                            ? 'bg-gradient-to-r from-pink-600 to-orange-500 text-white shadow'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Custom
                      </button>
                    </div>
                  )}
                </div>

                {angleSourceType === 'persona' && persona && persona.id !== 'none' && persona.referenceImage ? (
                  <div className="flex items-center gap-3 px-3 py-3 bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-xl select-none">
                    <img src={persona.referenceImage} alt="" className="w-14 h-14 rounded-lg object-cover" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-white truncate">{persona.name || 'Anonymous Persona'}</p>
                      <p className="text-[10px] text-[var(--text-tertiary)]">Using current active persona's reference face</p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div 
                      onClick={() => angleFileInputRef.current?.click()}
                      className="flex items-center gap-3 px-3 py-3 bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-xl cursor-pointer hover:bg-[var(--bg-overlay)]/50 transition-colors"
                    >
                      {angleSourceImage ? (
                        <img src={angleSourceImage} alt="" className="w-14 h-14 rounded-lg object-cover" />
                      ) : (
                        <div className="w-14 h-14 rounded-lg bg-[var(--bg-overlay)] flex items-center justify-center">
                          <Upload className="w-5 h-5 text-[var(--text-tertiary)]" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-white truncate">{angleSourceImageName || 'Upload custom image...'}</p>
                        <p className="text-[10px] text-[var(--text-tertiary)]">Click to choose any image from files</p>
                      </div>
                      <input 
                        ref={angleFileInputRef}
                        type="file" 
                        accept="image/*" 
                        className="hidden" 
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const b64 = await processImageFile(file);
                            setAngleSourceImage(b64);
                            setAngleSourceImageName(file.name);
                          } catch (err) {
                            toast.error('Failed to process image');
                          }
                        }} 
                      />
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openAssetPicker((url) => {
                          setAngleSourceImage(url);
                          setAngleSourceImageName('Selected from Asset Library');
                          setAngleSourceType('custom');
                        }, 'Select Source Image for Camera Angles');
                      }}
                      className="w-full py-2.5 px-3 rounded-xl bg-[var(--accent-primary)]/10 hover:bg-[var(--accent-primary)]/20 text-[var(--accent-primary)] border border-[var(--accent-primary)]/30 text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-sm"
                    >
                      <FolderHeart size={14} /> Choose from Asset Library
                    </button>
                    {angleSourceImage && (
                      <button 
                        onClick={() => { setAngleSourceImage(null); setAngleSourceImageName(null); }} 
                        className="text-[10px] text-rose-400/80 hover:text-rose-450 mt-1 pl-1 transition-colors block"
                      >
                        Remove custom image
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <label className="text-[10px] font-black uppercase tracking-widest text-[var(--text-tertiary)] flex items-center gap-1.5">
                  <Camera className="w-3 h-3" /> Camera Angle
                </label>
                <div className="bg-[var(--bg-elevated)]/60 border border-[var(--border-default)] rounded-2xl p-4 space-y-4">
                  <div>
                    <p className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase mb-2">Horizontal Direction</p>
                    <div className="grid grid-cols-3 gap-1.5 max-w-[200px] mx-auto">
                      {grid.map((row, ri) =>
                        row.map((cell, ci) => {
                          if (!cell) {
                            return (
                              <div key={`${ri}-${ci}`} className="h-12 flex items-center justify-center">
                                <div className="w-8 h-8 rounded-full bg-[var(--bg-overlay)]/40 flex items-center justify-center">
                                  <Camera className="w-4 h-4 text-[var(--text-muted)]" />
                                </div>
                              </div>
                            );
                          }
                          const isActive = angleHorizontal === cell.id;
                          return (
                            <button
                              key={cell.id}
                              onClick={() => setAngleHorizontal(cell.id)}
                              className={`h-12 rounded-xl text-[10px] font-bold transition-all ${
                                isActive
                                  ? 'bg-[var(--accent-primary)] text-white shadow-lg shadow-[var(--accent-primary)]/30'
                                  : 'bg-[var(--bg-overlay)]/60 text-[var(--text-secondary)] hover:bg-[var(--bg-overlay)] hover:text-white'
                              }`}
                            >
                              {cell.label}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div>
                    <p className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase mb-2">Vertical Elevation</p>
                    <div className="flex gap-1.5">
                      {VERTICAL_POSITIONS.map(p => (
                        <button
                          key={p.id}
                          onClick={() => setAngleVertical(p.id)}
                          className={`flex-1 py-2 rounded-xl text-[10px] font-bold transition-all ${
                            angleVertical === p.id
                              ? 'bg-[var(--accent-primary)] text-white shadow-lg shadow-[var(--accent-primary)]/30'
                              : 'bg-[var(--bg-overlay)]/60 text-[var(--text-secondary)] hover:bg-[var(--bg-overlay)] hover:text-white'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase mb-2">Shot Distance</p>
                    <div className="flex gap-1.5">
                      {DISTANCE_OPTIONS.map(p => (
                        <button
                          key={p.id}
                          onClick={() => setAngleDistance(p.id)}
                          className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${
                            angleDistance === p.id
                              ? 'bg-[var(--accent-primary)] text-white shadow-lg shadow-[var(--accent-primary)]/30'
                              : 'bg-[var(--bg-overlay)]/60 text-[var(--text-secondary)] hover:bg-[var(--bg-overlay)] hover:text-white'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-widest text-[var(--text-tertiary)] flex items-center gap-1.5">
                  <Cpu className="w-3 h-3" /> Model
                </label>
                <div className="relative">
                  <CompanyModelSelect
                    value={angleModel}
                    onChange={e => setAngleModel(e.target.value)}
                    className="w-full bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-xl px-3 py-2.5 text-sm text-white focus:ring-2 focus:ring-[var(--accent-primary)] outline-none appearance-none pr-10"
                  >
                    {angleModelOptions.map(m => {
                      const displayCost = billingInfo?.isCreator
                        ? `$${m.price.toFixed(3)}`
                        : angleModels.length > 0 ? `${m.price} credits` : 'Loading price…';
                      return (
                        <option key={m.id} value={m.id}>
                          {m.name} ({displayCost}){m.nsfw ? ' 🔞' : ''}
                        </option>
                      );
                    })}
                  </CompanyModelSelect>
                </div>
                {angleModelInfo?.nsfw && (
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30">
                    🔞 Uncensored — NSFW content enabled
                  </span>
                )}
              </div>

              <button
                onClick={handleAngleGenerate}
                disabled={angleGenerating || !angleSourceImg}
                className="w-full py-3 rounded-xl font-bold text-sm bg-gradient-to-r from-[var(--accent-primary)] to-[var(--accent-primary)] hover:from-[var(--accent-primary)] hover:to-[var(--accent-primary)] disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
              >
                {angleGenerating
                  ? <><Loader2 className="w-4 h-4 animate-spin" /> Generating...</>
                  : <><Camera className="w-4 h-4" /> Apply Camera Angle</>}
              </button>

              {!angleSourceImg && !angleGenerating && (
                <p className="text-center text-xs text-[var(--text-tertiary)]">Upload an image or set a persona reference image to get started</p>
              )}
            </div>

            {/* Right Output Column */}
            <div className="space-y-3 lg:sticky lg:top-4">
              <div className="aspect-square rounded-2xl bg-[var(--bg-base)] border border-[var(--border-subtle)] overflow-hidden relative group">
                {angleGenerating ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                    <Loader2 className="w-10 h-10 animate-spin text-[var(--accent-primary)]" />
                    <p className="text-xs text-[var(--text-tertiary)] animate-pulse">Repositioning camera...</p>
                  </div>
                ) : angleResult?.imageUrl ? (
                  <>
                    <img src={angleResult.imageUrl} alt="Angle result" className="absolute inset-0 w-full h-full object-contain" />
                    <div className="absolute bottom-2 right-2 flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => {
                        const a = document.createElement('a');
                        a.href = angleResult.imageUrl;
                        a.download = `reangled_image_${Date.now()}.png`;
                        a.target = '_blank';
                        a.click();
                      }} className="p-2 bg-black/60 backdrop-blur-md rounded-lg text-white hover:bg-black/80" title="Download">
                        <Download className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="absolute top-2 left-2 px-2.5 py-1 bg-black/60 backdrop-blur-md rounded-lg">
                      <span className="text-[10px] text-white font-medium">{angleResult.model}</span>
                    </div>
                  </>
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                    <Camera className="w-10 h-10 text-[var(--text-muted)] opacity-25" />
                    <p className="text-xs text-[var(--text-muted)]">Your reangled image will appear here</p>
                  </div>
                )}
              </div>

              {angleResult && !angleGenerating && (
                <button onClick={handleSaveAngleImage} disabled={angleSaved} className="w-full py-2.5 rounded-xl text-sm font-bold bg-[var(--accent-primary)] hover:bg-[var(--accent-primary)] text-white flex items-center justify-center gap-2 disabled:opacity-50 transition-all">
                  {angleSaved ? <><Check className="w-4 h-4" /> Saved!</> : <><CheckCircle2 className="w-4 h-4" /> Save to Library</>}
                </button>
              )}
            </div>
          </div>
        </div>

        <AssetPickerModal
          isOpen={isAssetPickerOpen}
          onClose={() => setIsAssetPickerOpen(false)}
          onSelectAsset={(url) => {
            if (assetPickerCallback) assetPickerCallback(url);
          }}
          title={assetPickerTitle}
          acceptMediaType={assetPickerMediaType}
          currentPersona={persona}
        />
      </div>
    );
  };

  if (activeTool === 'call-reel') {
    return <EditorLoading fallback={<p role="status">Opening Call to Reel…</p>}>
      <CallReel key={persona.id} lead={persona} personas={personas} close={() => setActiveTool(null)} />
    </EditorLoading>;
  }

  if (activeTool === 'conversation') {
    return <EditorLoading fallback={<p role="status">Opening conversation…</p>}>
      <ConversationStudio key={persona.id} lead={persona} personas={personas} close={() => setActiveTool(null)} />
    </EditorLoading>;
  }

  if (activeTool === 'product-studio') {
    return <div className="p-4 sm:p-6 space-y-5">
      <button type="button" onClick={() => setActiveTool(null)} className="btn-gold-secondary px-4 py-2 text-sm">Back to tools</button>
      <ProductStudio persona={persona} nav={nav} />
    </div>;
  }

  if (activeTool === 'carousel-creator') {
    return <div className="p-4 sm:p-6 space-y-5">
      <button type="button" onClick={() => setActiveTool(null)} className="btn-gold-secondary px-4 py-2 text-sm">Back to tools</button>
      <p className="text-sm text-slate-400">AI ToolKit / Carousel Creator</p>
      <CarouselCreator key={persona.id} persona={persona} />
    </div>;
  }

  if (activeTool === 'camera-angles') {
    return renderAngleToolMode();
  }

  if (activeTool === 'inpaint' || activeTool === 'retake') {
    return (
      <InpaintStudio retake={activeTool === 'retake'}
        persona={persona}
        onClose={() => setActiveTool(null)}
      />
    );
  }

  if (activeTool === '3d-studio') {
    return (
      <ThreeDStudio
        persona={persona}
        personas={personas}
        onSelectPersona={onSelectPersona}
        onClose={() => setActiveTool(null)}
      />
    );
  }

  if (activeTool === 'batch-face-swap') {
    return (
      <BatchFaceSwapStudio
        availableEditors={mode.adult?[]:editModels.map(m=>m.id)}
        referenceEditor={mode.adult?'':automatic('face-reference',mode,true,editModels)}
        loadingReference={!mode.adult && loadingEditors}
        personas={personas}
        activePersona={persona}
        onClose={() => setActiveTool(null)}
      />
    );
  }

  if(labIds.includes(desk))return <CreativeLab key={persona.id+desk} id={desk} persona={persona} close={()=>setDesk('')}/>;
  if (desk==='video-skin') return <EditorLoading fallback={<p>Loading video editor…</p>}><VideoSkin personas={personas||[]} close={()=>setDesk('')}/></EditorLoading>;
  if (desk==='video-repair') return <EditorLoading fallback={<p>Loading video editor…</p>}><VideoRepair models={videoModels} personas={personas||[]} personaId={persona.id} close={()=>setDesk('')}/></EditorLoading>;
  if (desk==='video-retake') return <EditorLoading fallback={<p>Loading video editor…</p>}><VideoRetake models={videoModels} personaId={persona.id} close={()=>setDesk('')}/></EditorLoading>;
  if (desk) return <CreativeDesk key={persona.id + ':' + desk} id={desk} persona={persona} nav={nav} close={() => setDesk('')} />;

  if (!activeTool) {
    return (
      <>
      <ToolDirectory media={toolMedia} entries={toolMedia === 'audio' ? soundTools : [...TOOLS, ...marketing]} favorites={favoriteTools}
        recent={Array.from(new Set([...recentTools, ...marketingRecent])).slice(0, 6)}
        toggle={toggleFavoriteTool} open={openTool} filter={filter} change={changeFilter} />

      <VoiceStudio
        isOpen={showVoiceStudio}
        onClose={() => setShowVoiceStudio(false)}
        persona={persona}
        onSendToTalkingHead={(audio, script) => {
          setShowVoiceStudio(false);
          setTalkingHeadAudio(audio);
          setTalkingHeadScript(script);
          setShowTalkingHead(true);
        }}
      />
      <TalkingHeadStudio
        isOpen={showTalkingHead}
        onClose={() => { setShowTalkingHead(false); setTalkingHeadAudio(undefined); setTalkingHeadScript(undefined); }}
        persona={persona}
        initialAudioUrl={talkingHeadAudio}
        initialScript={talkingHeadScript}
      />
      {showStoryChain && (
        <StoryChainStudio
          persona={persona}
          onClose={() => setShowStoryChain(false)}
        />
      )}
      {showHeadshot && (
        <HeadshotStudio persona={persona} onClose={() => setShowHeadshot(false)} />
      )}
      {showBatchEditor && <BatchImageStudio persona={persona} onClose={()=>setShowBatchEditor(false)} />}
      {showTimeMachine && (
        <TimeMachine persona={persona} onClose={() => setShowTimeMachine(false)} />
      )}
      {showHairstyle && (
        <HairstyleTryOn persona={persona} onClose={() => setShowHairstyle(false)} />
      )}
      {showMotionControl && (
        <MotionControlStudio persona={persona} isOpen={showMotionControl} onClose={() => setShowMotionControl(false)} />
      )}
      {showVirtualTryOn && (
        <VirtualTryOnModal persona={persona} onClose={() => setShowVirtualTryOn(false)} />
      )}
      <AssetPickerModal
        isOpen={isAssetPickerOpen}
        onClose={() => setIsAssetPickerOpen(false)}
        onSelectAsset={(url) => {
          if (assetPickerCallback) assetPickerCallback(url);
        }}
        title={assetPickerTitle}
        acceptMediaType={assetPickerMediaType}
        currentPersona={persona}
      />
      </>
    );
  }

  if (activeTool === 'group-photoshoot') {
    return (
      <div className="flex-1 flex flex-col h-full overflow-y-auto pr-2 custom-scrollbar pb-20 bg-[var(--bg-base)]">
        <div className="shrink-0 px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between bg-[var(--bg-elevated)]/50 backdrop-blur-md z-10">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setActiveTool(null)}
              className="p-2 -ml-2 rounded-xl text-[var(--text-secondary)] hover:text-white hover:bg-[var(--bg-overlay)] transition-colors"
            >
              <ChevronLeft size={20} />
            </button>
            <div className="flex items-center gap-3">
               <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 via-teal-500 to-[var(--accent-primary)] flex items-center justify-center text-white">
                  <Users size={16} />
               </div>
               <div>
                 <h2 className="text-sm font-bold text-white leading-tight">Group Crossover Photoshoot</h2>
                 <p className="text-[10px] text-[var(--text-muted)] mt-0.5">Combine saved personas and uploaded portraits.</p>
               </div>
            </div>
          </div>
        </div>
        <div className="p-6 max-w-6xl mx-auto w-full">
          <GroupPhotoshootStudio personas={personas || [persona]} activePersona={persona} />
        </div>
      </div>
    );
  }

  const guide = shelves.flatMap(s => s.cards).find(c=>c[0]===activeTool);
  const currentToolDetails = TOOLS.find(t => t.id === activeTool);
  const ToolIcon = currentToolDetails?.icon || (activeTool === 'face-swap' ? ArrowLeftRight : Sparkles);

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto pr-2 custom-scrollbar pb-20 bg-[var(--bg-base)]">
      {/* Header */}
      <div className="shrink-0 px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between bg-[var(--bg-elevated)]/50 backdrop-blur-md z-10">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => { setActiveTool(null); setSourceImage(null); setSourceVideo(null); setSourceVideoName(null); setResultImage(null); }}
            className="p-2 -ml-2 rounded-xl text-[var(--text-secondary)] hover:text-white hover:bg-[var(--bg-overlay)] transition-colors"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="flex items-center gap-3">
             <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${currentToolDetails?.color} flex items-center justify-center text-white`}>
                <ToolIcon size={16} />
             </div>
             <div>
               <h2 className="text-sm font-bold text-white leading-tight">{guide?.[1] ?? currentToolDetails?.title}</h2>
               <p className="text-[10px] text-[var(--text-muted)] mt-0.5">{guide?.[2] ?? currentToolDetails?.desc}</p>
             </div>
          </div>
        </div>
        
        {activeTool === 'video-edit' ? (
          videoModels.length > 0 && (
            <div className="flex items-center gap-2">
              <Settings2 size={14} className="text-[var(--text-tertiary)]" />
              <CompanyModelSelect
                value={selectedVideoModel}
                onChange={(e) => setSelectedVideoModel(e.target.value)}
                className="bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-lg px-2 py-1 text-xs text-[var(--text-secondary)] outline-none cursor-pointer"
              >
                {videoModels.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </CompanyModelSelect>
            </div>
          )
        ) : activeTool==='virtual-tryon' && (wornGarment || outfitEditor) ? <span className="text-xs">Auto · {routeLabel(outfitEditor)||'Unavailable'}</span> : faceEditorMissing ? <span>{loadingEditors?'Checking face editors…':'Reference editor unavailable'}</span> : activeTool==='face-swap' && referenceSwap ? <span className="text-xs">{routeLabel(faceEditor)}</span> : ['face-swap','bg-remover','virtual-tryon','upscaler','canvas'].includes(activeTool) ? <span className="text-xs">Specialized model</span> : (localRetouch || editModels.length > 0) && (
          <div className="flex items-center gap-2">
            <Settings2 size={14} className="text-[var(--text-tertiary)]" />
            <CompanyModelSelect
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-lg px-2 py-1 text-xs text-[var(--text-secondary)] outline-none cursor-pointer"
            >
              <option value="auto">Auto · {localRetouch ? 'On-device retouch' : routeLabel(automatic(activeTool||'edit',mode,true,editModels,paintMaskEnabled))||'Unavailable'}</option>
              {editModels.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </CompanyModelSelect>

          </div>
        )}
      </div>

      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {activeTool === 'skin-enhancer' || activeTool === 'upscaler' ? (
          <>
            {/* BATCH SIDEBAR */}
            <div className="w-full lg:w-80 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto p-5 space-y-6">
                <div className="space-y-4">
                  <h3 className="text-xs font-black uppercase tracking-wider text-white">Batch Options</h3>
                  
                  {activeTool === 'skin-enhancer' && (
                    <div className="space-y-2">
                      <label className="block text-sm">Enhance
                        <select value={skinArea} disabled={isBatchProcessing} onChange={e=>setSkinArea(e.target.value as SkinArea)} className="mt-2 block w-full rounded-lg bg-[var(--bg-input)] p-2">
                          <option>Face &amp; body</option><option>Face</option><option>Body</option>
                        </select>
                      </label>
                      <div className="flex justify-between items-center text-[11px] font-bold text-[var(--text-secondary)]">
                        <span>Enhancement Strength</span>
                        <span className="text-[var(--accent-primary)] font-mono">{Math.round(batchEnhancementStrength * 100)}%</span>
                      </div>
                      <input 
                        type="range" 
                        min="0.1" 
                        max="1.0" 
                        step="0.05" 
                        aria-label="Enhancement strength" disabled={isBatchProcessing} value={batchEnhancementStrength}
                        onChange={(e) => setBatchEnhancementStrength(parseFloat(e.target.value))}
                        className="w-full h-11 cursor-pointer accent-[var(--accent-primary)]"
                      />
                      <p className="text-[9px] text-[var(--text-muted)] leading-relaxed">Adjusts how strongly blemishes are softened and texture is smoothed.</p>
                    </div>
                  )}

                  {activeTool === 'upscaler' && (
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase tracking-wider text-[var(--text-tertiary)]">Target Upscale Quality</label>
                      <select 
                        value={batchUpscaleResolution} 
                        onChange={(e) => setBatchUpscaleResolution(e.target.value)}
                        className="w-full bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl px-3 py-2 text-xs text-white outline-none cursor-pointer"
                      >
                        <option value="2k">🖥️ 2K Resolution (High Definition)</option>
                        <option value="4k">📺 4K Resolution (Ultra High Definition)</option>
                      </select>
                      <p className="text-[9px] text-[var(--text-muted)] leading-relaxed">4K upscaling uses high-fidelity neural networks to reconstruct details.</p>
                    </div>
                  )}
                </div>

                {batchItems.length > 0 && (
                  <div className="pt-4 border-t border-white/5 space-y-3">
                    <div className="flex justify-between text-[11px] font-bold text-[var(--text-secondary)]">
                      <span>Total Files:</span>
                      <span className="text-white font-mono">{batchItems.length}</span>
                    </div>
                    <div className="flex justify-between text-[11px] font-bold text-[var(--text-secondary)]">
                      <span>Processed:</span>
                      <span className="text-white font-mono">
                        {batchItems.filter(item => item.status === 'done').length} / {batchItems.length}
                      </span>
                    </div>
                    <button 
                      onClick={() => {
                        batchItems.forEach(item => URL.revokeObjectURL(item.previewUrl));
                        setBatchItems([]);
                      }}
                      className="w-full py-2 bg-white/5 hover:bg-white/10 text-white rounded-xl text-xs font-bold transition-all border border-white/10"
                    >
                      Clear Queue
                    </button>
                  </div>
                )}
              </div>

              {/* FOOTER ACTIONS */}
              <div className="shrink-0 p-5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-2">
                {batchItems.length === 0 && <p className="text-xs text-[var(--text-muted)]">Add images to the queue before processing a batch.</p>}
                <button
                  onClick={handleBatchExecute}
                  disabled={pendingBatch.length === 0 || isBatchProcessing}
                  className={`w-full py-3 rounded-2xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${
                    pendingBatch.length === 0 || isBatchProcessing
                      ? 'bg-white/5 text-white/30 cursor-not-allowed border border-transparent'
                      : `bg-gradient-to-r ${currentToolDetails?.color} hover:brightness-110 text-white hover:scale-[1.01] shadow-lg shadow-black/20`
                  }`}
                >
                  {isBatchProcessing ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Sparkles size={16} />
                  )}
                  {isBatchProcessing ? 'Batch Processing...' : `Process Batch (${pendingBatch.length})`}
                </button>

                {batchItems.some(item => item.status === 'done') && (
                  <button
                    onClick={saveBatchToLibrary}
                    className="w-full py-2.5 bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-700 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2"
                  >
                    <Camera size={14} />
                    Save Finished to Library
                  </button>
                )}
              </div>
            </div>

            {/* BATCH VIEWPORT */}
            <div className="flex-1 bg-black overflow-hidden relative flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
                {batchItems.length === 0 ? (
                  <div 
                    onClick={() => batchFileInputRef.current?.click()}
                    className="h-full border-2 border-dashed border-white/10 hover:border-[var(--accent-primary)]/40 rounded-3xl flex flex-col items-center justify-center text-center p-8 bg-white/[0.01] hover:bg-white/[0.02] transition-all cursor-pointer relative min-h-[300px]"
                  >
                    <input 
                      type="file" 
                      multiple 
                      accept="image/*" 
                      ref={batchFileInputRef} 
                      onChange={handleBatchFileSelect}
                      className="hidden" 
                    />
                    <div className="w-16 h-16 rounded-2xl bg-white/5 flex items-center justify-center text-zinc-400 mb-4 border border-white/5">
                      <Upload size={32} />
                    </div>
                    <h3 className="text-lg font-bold text-white mb-2">Upload Batch Images</h3>
                    <p className="text-xs text-[var(--text-secondary)] max-w-sm leading-relaxed mb-1">
                      Drag and drop multiple low-resolution or portrait images here, or click to browse.
                    </p>
                    <p className="text-[10px] text-[var(--text-muted)] font-bold mb-4">Supports PNG, JPG, WebP — as many images as you want</p>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openAssetPicker((url) => {
                          setBatchItems((prev) => [
                            ...prev,
                            {
                              id: `batch-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
                              previewUrl: url,
                              status: 'idle',
                            },
                          ]);
                        }, 'Select Asset for Batch Processing');
                      }}
                      className="px-5 py-2.5 rounded-xl bg-[var(--accent-primary)]/20 hover:bg-[var(--accent-primary)]/30 text-[var(--accent-primary)] border border-[var(--accent-primary)]/40 text-xs font-bold flex items-center gap-2 transition-all shadow-lg"
                    >
                      <FolderHeart size={16} /> Choose from Asset Library
                    </button>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="flex justify-between items-center">
                      <h3 className="text-sm font-black text-white uppercase tracking-widest">Batch Processing Queue</h3>
                      <span className="text-xs text-[var(--text-muted)]">Completed images can be saved directly to vault</span>
                    </div>
                    
                    <div className={activeTool === 'skin-enhancer' ? 'grid grid-cols-1 xl:grid-cols-2 gap-4' : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4'}>
                      {batchItems.map((item) => (
                        <div 
                          key={item.id} 
                          className={`group relative rounded-2xl overflow-hidden border bg-[var(--bg-elevated)] flex flex-col transition-all duration-300 ${
                            item.status === 'processing' ? 'border-[var(--accent-primary)]/50 shadow-lg shadow-[var(--accent-primary)]/5' :
                            item.status === 'done' ? 'border-emerald-500/50' :
                            item.status === 'failed' ? 'border-rose-500/50' : 'border-white/5'
                          }`}
                        >
                          <div className="relative aspect-square w-full bg-black/45 overflow-hidden">
                            {activeTool === 'skin-enhancer' && item.status === 'done' && item.resultUrl
                              ? <BeforeAfterSlider beforeImage={item.previewUrl} afterImage={item.resultUrl} />
                              : <img
                              src={item.status === 'done' && item.resultUrl ? item.resultUrl : item.previewUrl} 
                              alt="Preview" 
                              className="w-full h-full object-contain" 
                            />}
                            
                            {item.status === 'processing' && (
                              <div className="absolute inset-0 bg-black/75 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2">
                                <Loader2 size={24} className="animate-spin text-[var(--accent-primary)]" />
                                <span className="text-[9px] font-black text-[var(--accent-primary)] uppercase tracking-widest">Processing</span>
                              </div>
                            )}
                            
                            {item.status === 'done' && activeTool !== 'skin-enhancer' && (
                              <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-emerald-500/90 flex items-center justify-center text-white shadow border border-emerald-400/20">
                                <CheckCircle2 size={14} />
                              </div>
                            )}
                            
                            {item.status === 'failed' && (
                              <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center p-3 text-center gap-1.5">
                                <AlertTriangle size={20} className="text-rose-400" />
                                <span className="text-[8px] font-bold text-rose-300 leading-tight truncate max-w-full">
                                  {item.error || 'Failed'}
                                </span>
                              </div>
                            )}
                          </div>
                          
                          <div className="p-2.5 flex items-center justify-between gap-2 border-t border-white/5">
                            <div className="min-w-0 flex-1">
                              <p className="text-[10px] font-bold text-zinc-300 truncate leading-none mb-1">{item.file?.name || 'Library Asset'}</p>
                              <p className="text-[8px] font-mono text-zinc-500 font-bold leading-none">
                                {item.file ? `${(item.file.size / (1024 * 1024)).toFixed(2)} MB` : 'Asset Library'}
                              </p>
                            </div>
                            {activeTool === 'skin-enhancer' && item.status === 'done' && !isBatchProcessing && (
                              <button type="button" className="min-h-11 px-3 text-sm text-[var(--accent-primary)]"
                                onClick={() => setBatchItems(items=>items.map(entry=>entry.id===item.id
                                  ? {...entry,status:'idle',resultUrl:undefined} : entry))}>
                                Requeue original
                              </button>
                            )}
                            {item.status === 'idle' && !isBatchProcessing && (
                              <button 
                                onClick={() => {
                                  URL.revokeObjectURL(item.previewUrl);
                                  setBatchItems(prev => prev.filter(x => x.id !== item.id));
                                }}
                                className="p-1 rounded bg-white/5 hover:bg-rose-500/20 hover:text-rose-400 text-zinc-400 transition-colors"
                              >
                                  <X size={12} />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Editor sidebar */}
            <div className="w-full lg:w-80 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-5 space-y-6">
            
            {/* Source Image/Video Panel */}
            {activeTool === 'video-edit' ? (
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-[var(--text-tertiary)]">Target Video</label>
                {sourceVideo ? (
                  <div className="relative aspect-video rounded-2xl overflow-hidden border border-[var(--border-default)] group bg-black/40">
                    <video src={sourceVideo} onLoadedMetadata={e=>setEditSeconds(e.currentTarget.duration)} className="w-full h-full object-cover" muted playsInline />
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                       <button onClick={() => { setSourceVideo(null); setSourceVideoName(null); setResultImage(null); }} className="p-2 bg-rose-500 rounded-full text-white"><X size={16}/></button>
                    </div>
                  </div>
                ) : (
                  <div
                    onClick={() => videoInputRef.current?.click()}
                    className="w-full aspect-square rounded-2xl border-2 border-dashed border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-white hover:border-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/5 flex flex-col items-center justify-center gap-3 transition-all cursor-pointer"
                  >
                    <Upload size={24} />
                    <span className="text-xs font-bold">Upload Video</span>
                    <span className="text-[10px] text-[var(--text-muted)]">MP4, MOV, WebM supported</span>
                  </div>
                )}
                <input type="file" ref={videoInputRef} hidden accept="video/*" onChange={handleVideoUpload} />
              </div>
            ) : (
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-[var(--text-tertiary)]">Target Image</label>
                {sourceImage ? (
                  <div className="relative aspect-square rounded-2xl overflow-hidden border border-[var(--border-default)] group">
                    <img src={sourceImage} alt="Source" className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center gap-2 transition-opacity">
                      <button onClick={() => openAssetPicker((url) => { setSourceImage(url); setResultImage(null); }, 'Select Target Image')} className="px-3 py-1.5 bg-pink-500 rounded-xl text-xs font-bold text-white shadow-lg hover:brightness-110 flex items-center gap-1.5">
                        <FolderHeart size={14} /> Change from Library
                      </button>
                      <button onClick={() => { setSourceImage(null); setResultImage(null); }} className="p-2 bg-rose-500 rounded-full text-white hover:bg-rose-600"><X size={16}/></button>
                    </div>
                  </div>
                ) : (
                  <div 
                    onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    className={`w-full rounded-2xl border-2 border-dashed p-4 transition-all ${
                      isDragging
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 text-[var(--accent-primary)] scale-[1.02] shadow-[0_0_30px_rgba(231,196,119,0.15)]'
                        : 'border-[var(--border-strong)] bg-[var(--bg-elevated)]/40 hover:border-[var(--accent-primary)]/40'
                    }`}
                  >
                    <div className="text-center space-y-1 mb-3">
                      <div className="w-10 h-10 rounded-full bg-[var(--accent-primary)]/10 text-[var(--accent-primary)] mx-auto flex items-center justify-center border border-[var(--accent-primary)]/20">
                        <Upload size={20} className={isDragging ? 'animate-bounce' : ''} />
                      </div>
                      <div className="text-xs font-bold text-white">
                        {isDragging ? 'Drop Image Here' : 'Select Target Image'}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">PNG, JPG, WEBP supported</div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => openAssetPicker((url) => { setSourceImage(url); setResultImage(null); }, 'Select Target Image')}
                        className="p-2.5 rounded-xl bg-white/5 hover:bg-[var(--accent-primary)]/10 border border-white/10 hover:border-[var(--accent-primary)]/40 text-left transition-all group flex flex-col gap-1"
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--accent-primary)] group-hover:text-[var(--accent-primary)]">
                          <FolderHeart size={14} /> Choose from Assets
                        </div>
                        <div className="text-[9px] text-[var(--text-muted)] leading-tight">Pick persona or library photo</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="p-2.5 rounded-xl bg-white/5 hover:bg-emerald-500/10 border border-white/10 hover:border-emerald-500/40 text-left transition-all group flex flex-col gap-1"
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400 group-hover:text-emerald-300">
                          <Upload size={14} /> Upload from Device
                        </div>
                        <div className="text-[9px] text-[var(--text-muted)] leading-tight">Browse files from computer</div>
                      </button>
                    </div>
                  </div>
                )}
                <input type="file" ref={fileInputRef} hidden accept="image/*" onChange={handleFileUpload} />
              </div>
            )}

            {activeTool === 'beautify' && selectedModel === 'auto' && !paintMaskEnabled && (
              <label className="block rounded-xl bg-[var(--bg-elevated)] p-4 text-sm">
                Retouch strength <span className="float-right text-[var(--accent-primary)]">{Math.round(portraitStrength*100)}%</span>
                <input type="range" min="0" max="100" value={Math.round(portraitStrength*100)}
                  disabled={isProcessing} onChange={event=>setPortraitStrength(event.currentTarget.valueAsNumber/100)}
                  className="block w-full h-11 accent-[var(--accent-primary)]" />
                <span className="text-xs text-[var(--text-secondary)]">Apply Effect to update the portrait from the original.</span>
              </label>
            )}

            {/* Masking Canvas Toggle */}
            {sourceImage && (activeTool === 'beautify' || activeTool === 'morph' || activeTool === 'muscle' || activeTool === 'ink' || activeTool === 'teleport') && (
              <div className="p-4 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-default)] space-y-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5"><PenTool size={14} className="text-[var(--accent-primary)]" /> Paint Mask</span>
                    <span className="text-[10px] text-[var(--text-muted)] block">Edit only selected areas</span>
                  </div>
                  <button
                    onClick={() => {
                      setPaintMaskEnabled(!paintMaskEnabled);
                      if (!paintMaskEnabled) {
                        setResultImage(null);
                      }
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${paintMaskEnabled ? 'bg-[var(--accent-primary)]' : 'bg-white/10'}`}
                  >
                    <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${paintMaskEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
                  </button>
                </div>

                {paintMaskEnabled && (
                  <div className="space-y-4 pt-2 border-t border-white/5">
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-[10px] font-bold text-[var(--text-muted)]">
                        <span>Brush Size: {brushSize}px</span>
                      </div>
                      <input 
                        type="range" 
                        min="5" 
                        max="100" 
                        value={brushSize} 
                        onChange={(e) => setBrushSize(parseInt(e.target.value))} 
                        className="w-full accent-[var(--accent-primary)]"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button 
                        onClick={handleUndo} 
                        disabled={canvasHistory.length <= 1}
                        className="flex-1 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white font-bold text-[10px] border border-white/10 transition-colors disabled:opacity-30"
                      >
                        Undo
                      </button>
                      <button 
                        onClick={handleClearMask}
                        className="flex-1 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-bold text-[10px] border border-rose-500/20 transition-colors"
                      >
                        Clear Mask
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}



            {/* Prompt Templates */}
            {activeTool !== 'video-edit' && (
              <div className="space-y-2">
                <button
                  onClick={() => setShowTemplates(!showTemplates)}
                  className="w-full flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-[var(--text-tertiary)] hover:text-white transition-colors"
                >
                  <span className="flex items-center gap-1.5"><FileText size={12} className="text-[var(--accent-primary)]" /> Prompt Templates</span>
                  <span className="text-[8px]">{showTemplates ? '▲' : '▼'}</span>
                </button>
                {showTemplates && (
                  <div className="space-y-1.5">
                    {[
                      { label: '📸 Instagram Glow-Up', prompt: 'Enhance skin for an Instagram-ready glow. Soft studio lighting, flawless complexion, dewy finish. Keep the face exactly the same.' },
                      { label: '🎬 TikTok Energy', prompt: 'Add vibrant, high-energy look. Bright colors, sharp contrast, youthful glow. Maintain all facial features identically.' },
                      { label: '💼 Professional LinkedIn', prompt: 'Clean, corporate headshot refinement. Subtle skin smoothing, professional lighting. No feature changes.' },
                      { label: '✨ Red Carpet Ready', prompt: 'Glamorous red carpet enhancement. Flawless skin, soft contouring highlights. Preserve exact bone structure and identity.' },
                      { label: '🌿 Natural & Minimal', prompt: 'Minimal, barely-there enhancement. Just remove blemishes and even skin tone. Keep everything else 100% natural.' },
                    ].map((tmpl, i) => (
                      <button
                        key={i}
                        onClick={() => setCustomPromptOverride(tmpl.prompt)}
                        className="w-full text-left p-2.5 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--accent-primary)]/10 border border-transparent hover:border-[var(--accent-primary)]/20 transition-all"
                      >
                        <span className="text-xs font-bold text-white block">{tmpl.label}</span>
                        <span className="text-[10px] text-[var(--text-muted)] line-clamp-1 mt-0.5">{tmpl.prompt}</span>
                      </button>
                    ))}
                    {savedPrompts.length > 0 && (
                      <>
                        <div className="text-[9px] font-bold text-[var(--text-muted)] uppercase tracking-wider pt-2 border-t border-[var(--border-subtle)]">Your Saved Prompts</div>
                        {savedPrompts.map((sp, i) => (
                          <div key={i} className="flex items-center gap-1">
                            <button
                              onClick={() => setCustomPromptOverride(sp.prompt)}
                              className="flex-1 text-left p-2.5 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--accent-primary)]/10 border border-transparent hover:border-[var(--accent-primary)]/20 transition-all"
                            >
                              <span className="text-xs font-bold text-white block">💾 {sp.label}</span>
                              <span className="text-[10px] text-[var(--text-muted)] line-clamp-1 mt-0.5">{sp.prompt}</span>
                            </button>
                            <button
                              onClick={() => {
                                const next = savedPrompts.filter((_, j) => j !== i);
                                setSavedPrompts(next);
                                accountLocalStorage.setItem('ai_tools_saved_prompts', JSON.stringify(next));
                              }}
                              className="p-1.5 rounded-lg text-rose-400/50 hover:text-rose-400 transition-colors shrink-0"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ))}
                      </>
                    )}
                    <button
                      onClick={() => {
                        const currentPrompt = customPromptOverride || getToolPrompt();
                        const label = currentPrompt.slice(0, 30) + '...';
                        const next = [...savedPrompts, { label, prompt: currentPrompt, tool: activeTool || '' }];
                        setSavedPrompts(next);
                        accountLocalStorage.setItem('ai_tools_saved_prompts', JSON.stringify(next));
                        toast.success('Prompt saved!');
                      }}
                      className="w-full p-2 rounded-xl border border-dashed border-[var(--accent-primary)]/30 text-[10px] font-bold text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/10 transition-colors"
                    >
                      + Save Current Prompt
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Video Editor controls */}
            {activeTool === 'video-edit' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  {sourceVideo&&<div className="rounded-xl border border-white/15 p-3 mb-4 space-y-1">
                    <button type="button" disabled={isProcessing} onClick={clearVideoObstruction} className="font-semibold text-sm text-amber-300 disabled:opacity-50">Clear brief obstructions · Free</button>
                    <p className="text-xs text-[var(--text-secondary)]">Try this first for steady shots. Asking the AI editor to remove an obstruction also runs this check before the paid edit.</p>
                  </div>}
                  <p className="text-xs">{<Continuity model={selectedVideoModel} seconds={sourceVideo?editSeconds:0} enabled={enhanced} change={setEnhanced}/>}</p>
                  <label className="text-[10px] font-black uppercase tracking-widest text-[var(--text-tertiary)]">Styling Prompt</label>
                  <textarea
                    value={videoPrompt}
                    onChange={(e) => setVideoPrompt(e.target.value)}
                    placeholder="e.g. Cartoon anime style, 3D animated model, vintage movie look..."
                    className="w-full h-24 bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-xl px-3 py-3 text-sm text-white outline-none resize-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-widest text-[var(--text-tertiary)]">
                    <span>Styling Strength: {Math.round(editStrength * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="100"
                    step="5"
                    value={editStrength * 100}
                    onChange={(e) => setEditStrength(parseInt(e.target.value) / 100)}
                    className="w-full accent-[var(--accent-primary)]"
                  />
                  <p className="text-[9px] text-[var(--text-muted)] leading-relaxed">
                    Lower strength keeps the original video structure; higher strength transforms the video more aggressively.
                  </p>
                </div>
              </div>
            )}

            {activeTool === 'morph' && (
              <div className="space-y-4">
                <div className="flex justify-between items-center text-xs font-bold text-[var(--text-secondary)]"><span>Slimmer</span><span>Thicker</span></div>
                <input type="range" min="-100" max="100" value={morphValue} onChange={(e) => setMorphValue(parseInt(e.target.value))} className="w-full accent-[var(--accent-primary)]" />
                <div className="text-center text-2xl font-black text-[var(--accent-primary)]">{morphValue > 0 ? '+' : ''}{morphValue}%</div>
              </div>
            )}

            {activeTool === 'muscle' && (
              <div className="space-y-2">
                {(['lean', 'athletic', 'bodybuilder'] as const).map(lvl => (
                  <button 
                    key={lvl}
                    onClick={() => setMuscleLevel(lvl)}
                    className={`w-full p-3 rounded-xl border text-sm font-bold uppercase tracking-wider transition-colors ${muscleLevel === lvl ? 'bg-orange-500/20 border-orange-500/50 text-orange-400' : 'bg-[var(--bg-elevated)] border-transparent text-[var(--text-tertiary)] hover:bg-[var(--bg-overlay)]'}`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            )}

            {activeTool === 'ink' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-widest text-[var(--text-tertiary)]">Placement</label>
                  <select value={inkPlacement} onChange={(e) => setInkPlacement(e.target.value)} className="w-full bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-xl px-3 py-3 text-sm text-white outline-none">
                    <option>Left Arm</option><option>Right Arm</option><option>Chest</option><option>Neck</option><option>Full Back</option><option>Leg</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-black uppercase tracking-widest text-[var(--text-tertiary)]">Design Description</label>
                    <button 
                      onClick={() => setShowInkSuggestions(!showInkSuggestions)}
                      className="flex items-center gap-1 text-[10px] font-bold text-[var(--accent-primary)] hover:text-[var(--accent-primary)] transition-colors bg-[var(--accent-primary)]/10 hover:bg-[var(--accent-primary)]/20 px-2 py-0.5 rounded-full border border-[var(--accent-primary)]/20"
                    >
                      <Sparkles size={11} /> 
                      {showInkSuggestions ? 'Hide Ideas' : 'View Ideas'}
                    </button>
                  </div>
                  <textarea 
                    value={inkDesc} 
                    onChange={(e) => setInkDesc(e.target.value)} 
                    placeholder="e.g. Neo-traditional rose with dagger..." 
                    className="w-full h-24 bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-xl px-3 py-3 text-sm text-white outline-none resize-none" 
                  />

                  {showInkSuggestions && (
                    <div className="mt-3 bg-[var(--bg-surface)] border border-[var(--border-default)] p-3 rounded-xl space-y-3 shadow-inner">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-white">Visual Tattoo Styles</span>
                        <span className="text-[10px] text-[var(--text-muted)]">Click any style to apply</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { title: 'Neo-Traditional Rose', desc: 'Bold, dark linework with deep color saturation and dynamic shading of a blooming rose', icon: '🌹' },
                          { title: 'Tribal Geometric', desc: 'Crisp black geometric and symmetrical tribal patterns with intricate sacred symbols', icon: '⚜️' },
                          { title: 'Japanese Dragon', desc: 'Classic Irezumi wind bars, a coiling dragon with scales and delicate cherry blossoms', icon: '🐉' },
                          { title: 'Fine Line Minimalist', desc: 'Delicate fine line minimalist black botanical stems and clean aesthetic script', icon: '🌿' },
                          { title: 'Black & Grey Portrait', desc: 'Highly detailed, photorealistic black and grey portrait with cinematic contrast', icon: '🗿' },
                          { title: 'Traditional Dagger', desc: 'Bold old-school American traditional dagger with vibrant reds and stark black shading', icon: '🗡️' }
                        ].map((item, idx) => (
                          <button
                            key={idx}
                            onClick={() => {
                              setInkDesc(`${item.title}: ${item.desc}`);
                              setShowInkSuggestions(false);
                            }}
                            className="flex flex-col text-left bg-[var(--bg-elevated)] hover:bg-[var(--accent-primary)]/10 border border-[var(--border-default)] hover:border-[var(--accent-primary)]/40 rounded-lg p-2.5 transition-all gap-1 h-full select-none"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm bg-[var(--accent-primary)]/20 w-6 h-6 rounded flex items-center justify-center">{item.icon}</span>
                              <span className="text-xs font-bold text-white leading-tight">{item.title}</span>
                            </div>
                            <span className="text-[10px] text-[var(--text-muted)] leading-relaxed line-clamp-2 mt-0.5">{item.desc}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTool === 'teleport' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-widest text-[var(--text-tertiary)]">Destination Preset</label>
                  <select 
                    value={teleportPreset} 
                    onChange={(e) => {
                      setTeleportPreset(e.target.value);
                      if (e.target.value !== 'Custom') {
                        setTeleportLoc(e.target.value);
                      } else {
                        setTeleportLoc('');
                      }
                    }} 
                    className="w-full bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-xl px-3 py-3 text-sm text-white outline-none"
                  >
                    <option>Paris, Eiffel Tower</option>
                    <option>New York, Times Square</option>
                    <option>Tokyo, Shibuya Crossing</option>
                    <option>Rome, Colosseum</option>
                    <option>London, Big Ben</option>
                    <option>Bali, Tropical Beach</option>
                    <option>Dubai, Burj Khalifa</option>
                    <option>Custom</option>
                  </select>
                </div>

                {teleportPreset === 'Custom' && (
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black uppercase tracking-widest text-[var(--text-tertiary)]">Custom Destination</label>
                    <input 
                      type="text" 
                      value={teleportLoc} 
                      onChange={(e) => setTeleportLoc(e.target.value)} 
                      placeholder="e.g. Santorini, Greece" 
                      className="w-full bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-xl px-3 py-3 text-sm text-white outline-none" 
                    />
                  </div>
                )}
              </div>
            )}

            {activeTool === 'canvas' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-[var(--text-tertiary)]">Outpaint Directions (Select Multiple)</label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'left', label: 'Extend left', icon: '⬅️' },
                      { id: 'right', label: 'Extend right', icon: '➡️' },
                      { id: 'up', label: 'Extend up', icon: '⬆️' },
                      { id: 'down', label: 'Extend down', icon: '⬇️' },
                      { id: 'zoom', label: 'Zoom out', icon: '🔍' },
                    ].map((dir) => {
                      const isChecked = outpaintDirections.includes(dir.id);
                      return (
                        <button
                          key={dir.id}
                          type="button"
                          onClick={() => {
                            setOutpaintDirections(prev => 
                              isChecked ? prev.filter(d => d !== dir.id) : dir.id==='zoom' ? ['zoom'] : [...prev.filter(d=>d!=='zoom'),dir.id]
                            );
                          }}
                          className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                            isChecked
                              ? 'bg-pink-500/20 border-pink-500/50 text-white shadow-md shadow-pink-500/10'
                              : 'bg-[var(--bg-elevated)] border-[var(--border-default)] text-[var(--text-secondary)] hover:text-white hover:border-white/20'
                          }`}
                        >
                          <div className={`w-4 h-4 rounded flex items-center justify-center border transition-all ${
                            isChecked ? 'bg-pink-500 border-pink-400 text-white' : 'border-zinc-600 bg-black/40'
                          }`}>
                            {isChecked && <Check size={10} strokeWidth={3} />}
                          </div>
                          <span>{dir.icon}</span>
                          <span>{dir.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {outpaintDirections.includes('zoom') && (
                  <div className="space-y-2 p-3.5 bg-pink-500/10 border border-pink-500/30 rounded-2xl animate-in fade-in duration-200">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-black uppercase tracking-widest text-pink-300 flex items-center gap-1.5">
                        <ZoomIn size={14} className="text-pink-400" /> Zoom Out Percentage
                      </label>
                      <span className="text-xs font-black text-white bg-pink-500/30 px-2.5 py-0.5 rounded-full border border-pink-500/40 font-mono">
                        {outpaintZoomScale}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="10"
                      max="200"
                      step="5"
                      value={outpaintZoomScale}
                      onChange={(e) => setOutpaintZoomScale(Number(e.target.value))}
                      className="w-full accent-pink-500 cursor-pointer"
                    />
                    <div className="flex justify-between text-[8px] font-bold text-zinc-400 uppercase tracking-wider">
                      <span>10% (Close)</span>
                      <span>100% (Standard)</span>
                      <span>200% (Ultra Wide)</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTool === 'face-swap' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-widest text-[var(--text-tertiary)]">Swap Mode</label>
                  {faceEditorMissing && !loadingEditors && <button type="button" onClick={loadEditors} className="text-xs underline">Retry loading editors</button>}
                  {wantsFaceEditor && <label className="flex gap-2 items-center text-xs py-2">
                    <input type="checkbox" checked={useSpecialist} disabled={isProcessing}
                      onChange={event=>setUseSpecialist(event.target.checked)} />
                    Use the original WaveSpeed face swap
                  </label>}
                  {referenceSwap && sourceImage && <div className="space-y-2 py-2 text-xs">
                    {scanning && <p role="status">Locating faces on this device…</p>}
                    {faces.length>1 && <>
                      <p>Choose one face, numbered from left to right.</p>
                      <div className="flex flex-wrap gap-2">{faces.map((box,i)=>
                        <button key={i} type="button" disabled={isProcessing} className="rounded border px-3 py-2"
                          aria-pressed={focus===box} onClick={()=>setFocus(box)}>Face {i+1}</button>)}</div>
                    </>}
                    {!scanning && !faces.length && <p>For a small face, position the oval manually.</p>}
                    {!scanning && <label className="flex gap-2 items-center">
                      <input type="checkbox" checked={!!focus} disabled={isProcessing}
                        onChange={e=>setFocus(e.target.checked?(faces.length===1?faces[0]:{kind:'face',x:0.5,y:0.3,width:0.12}):undefined)} />
                      Limit changes to the face
                    </label>}
                    {!scanning && focus && <>
                      <p>Tap the center of the face. Fit the oval around the forehead, cheeks and chin. Only the oval will change.</p>
                      <div className="relative cursor-crosshair" onClick={e=>{
                        if(isProcessing)return;
                        const r=e.currentTarget.getBoundingClientRect();
                        setFocus({...focus,x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height});
                      }}>
                        <img src={sourceImage} alt="Face placement" className="block w-full" draggable={false}/>
                        <span className="absolute rounded-full border-2 border-teal-300 pointer-events-none"
                          style={{left:focus.x*100+'%',top:focus.y*100+'%',width:focus.width*100+'%',aspectRatio:'1 / 1.32',transform:'translate(-50%,-50%)'}}/>
                      </div>
                      {(['width','x','y'] as const).map(axis=><label key={axis} className="flex justify-between">
                        {{width:'Face width',x:'Horizontal',y:'Vertical'}[axis]}
                        <input type="range" disabled={isProcessing} min={axis==='width'?4:0} max={axis==='width'?60:100}
                          step={0.1} value={focus[axis]*100} onChange={e=>setFocus({...focus,[axis]:Number(e.target.value)/100})}/>
                      </label>)}
                    </>}
                  </div>}
                  {referenceSwap && !focus && !scanning && <p className="text-xs text-[var(--text-secondary)]">Reference editing can change nearby details. Compare the face and background before saving.</p>}
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-[var(--bg-elevated)] rounded-xl border border-[var(--border-default)]">
                    <button
                      type="button"
                      onClick={() => setSwapMode('face')}
                      className={`py-2 px-1 rounded-lg text-[10px] font-bold transition-all flex flex-col items-center gap-1 ${
                        swapMode === 'face'
                          ? 'bg-pink-500 text-white shadow-md'
                          : 'text-[var(--text-secondary)] hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <span className="text-xs">👤</span>
                      <span>Face Only</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSwapMode('head')}
                      className={`py-2 px-1 rounded-lg text-[10px] font-bold transition-all flex flex-col items-center gap-1 ${
                        swapMode === 'head'
                          ? 'bg-pink-500 text-white shadow-md'
                          : 'text-[var(--text-secondary)] hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <span className="text-xs">💇‍♀️</span>
                      <span>Head & Hair</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSwapMode('body')}
                      className={`py-2 px-1 rounded-lg text-[10px] font-bold transition-all flex flex-col items-center gap-1 ${
                        swapMode === 'body'
                          ? 'bg-pink-500 text-white shadow-md'
                          : 'text-[var(--text-secondary)] hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <span className="text-xs">🧍‍♀️</span>
                      <span>Full Person</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-[var(--text-tertiary)]">
                    {swapMode === 'head' ? 'Source Head & Hair Image' : swapMode === 'body' ? 'Source Person / Character Image' : 'Source Face Image'}
                  </label>
                  {faceSwapFaceImage ? (
                    <div className="relative aspect-square rounded-2xl overflow-hidden border border-pink-500/30 group">
                      <img src={faceSwapFaceImage} alt="Face" className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center gap-2 transition-opacity">
                        <button onClick={() => openAssetPicker((url) => setFaceSwapFaceImage(url), 'Select Source Face')} className="px-3 py-1.5 bg-pink-500 rounded-xl text-xs font-bold text-white shadow-lg flex items-center gap-1.5">
                          <FolderHeart size={14} /> Change from Library
                        </button>
                        <button onClick={() => setFaceSwapFaceImage(null)} className="p-2 bg-rose-500 rounded-full text-white"><X size={16}/></button>
                      </div>
                      <div className="absolute bottom-2 left-2 px-2 py-1 bg-pink-500/80 rounded-lg text-[9px] font-bold text-white">
                        {swapMode === 'head' ? 'Head Source' : swapMode === 'body' ? 'Person Source' : 'Face Source'}
                      </div>
                    </div>
                  ) : (
                    <div className="w-full rounded-2xl border-2 border-dashed border-[var(--accent-primary)]/30 p-4 bg-[var(--bg-elevated)]/40 hover:border-[var(--accent-primary)]/60 transition-all">
                      <div className="text-center space-y-1 mb-3">
                        <div className="w-10 h-10 rounded-full bg-[var(--accent-primary)]/10 text-[var(--accent-primary)] mx-auto flex items-center justify-center border border-[var(--accent-primary)]/20">
                          <Upload size={20} />
                        </div>
                        <div className="text-xs font-bold text-white">
                          {swapMode === 'head' ? 'Select Head & Hair Source' : swapMode === 'body' ? 'Select Person Source' : 'Select Face Source'}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)]">PNG, JPG, WEBP supported</div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => openAssetPicker((url) => setFaceSwapFaceImage(url), 'Select Source Face')}
                          className="p-2.5 rounded-xl bg-white/5 hover:bg-[var(--accent-primary)]/10 border border-white/10 hover:border-[var(--accent-primary)]/40 text-left transition-all group flex flex-col gap-1"
                        >
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--accent-primary)] group-hover:text-[var(--accent-primary)]">
                            <FolderHeart size={14} /> Choose from Assets
                          </div>
                          <div className="text-[9px] text-[var(--text-muted)] leading-tight">Pick saved face</div>
                        </button>

                        <button
                          type="button"
                          onClick={() => faceFileInputRef.current?.click()}
                          className="p-2.5 rounded-xl bg-white/5 hover:bg-emerald-500/10 border border-white/10 hover:border-emerald-500/40 text-left transition-all group flex flex-col gap-1"
                        >
                          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400 group-hover:text-emerald-300">
                            <Upload size={14} /> Upload from Device
                          </div>
                          <div className="text-[9px] text-[var(--text-muted)] leading-tight">Browse from computer</div>
                        </button>
                      </div>
                    </div>
                  )}
                  <input 
                    type="file" 
                    ref={faceFileInputRef} 
                    hidden 
                    accept="image/*" 
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const b64 = await processImageFile(file);
                        setFaceSwapFaceImage(b64);
                      } catch (err) {
                        toast.error('Failed to process image');
                      }
                    }} 
                  />
                </div>
              </div>
            )}

            {activeTool === 'virtual-tryon' && (
              <div className="space-y-4">
                <label className="block text-sm">Garment reference
                  <select disabled={isProcessing} className="mt-2 w-full rounded-xl bg-[var(--bg-elevated)] p-3" value={wornGarment?'worn':'alone'} onChange={e=>setWornGarment(e.target.value==='worn')}>
                    <option value="worn">Worn by a person</option>
                    <option value="alone">Clothing alone</option>
                  </select>
                </label>
                <p className="text-xs text-[var(--text-muted)]">Each outfit uses credits. Choose the same reference type for the whole batch.</p>
                <div className="flex bg-[var(--bg-elevated)] p-1 rounded-xl border border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setTryOnMode('single');
                      if (garmentImages.length > 0 && !garmentImage) setGarmentImage(garmentImages[0]);
                    }}
                    className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                      tryOnMode === 'single' ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-md' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Single Outfit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTryOnMode('multiple');
                      if (garmentImage && garmentImages.length === 0) setGarmentImages([garmentImage]);
                    }}
                    className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                      tryOnMode === 'multiple' ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-md' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Multiple Outfits
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-black uppercase tracking-widest text-[var(--text-tertiary)] flex items-center gap-1.5">
                      {tryOnMode === 'multiple' ? (
                        <>
                          <Sparkles size={11} className="text-emerald-400" />
                          Choose up to 6 outfits ({garmentImages.length}/6)
                        </>
                      ) : (
                        'Garment Image'
                      )}
                    </label>
                    {tryOnMode === 'multiple' && garmentImages.length > 0 && (
                      <button
                        type="button"
                        onClick={() => { setGarmentImages([]); setGarmentImage(null); }}
                        className="text-[10px] font-bold text-rose-400 hover:text-rose-300"
                      >
                        Clear All
                      </button>
                    )}
                  </div>

                  {tryOnMode === 'single' ? (
                    /* Single Outfit Upload Card */
                    garmentImage ? (
                      <div className="relative aspect-square rounded-2xl overflow-hidden border border-emerald-500/30 group">
                        <img src={garmentImage} alt="Garment" className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center gap-2 transition-opacity">
                          <button onClick={() => openAssetPicker((url) => { setGarmentImage(url); setGarmentImages([url]); }, 'Select Garment Photo')} className="px-3 py-1.5 bg-emerald-500 rounded-xl text-xs font-bold text-white shadow-lg flex items-center gap-1.5">
                            <FolderHeart size={14} /> Change from Library
                          </button>
                          <button onClick={() => { setGarmentImage(null); setGarmentImages([]); }} className="p-2 bg-rose-500 rounded-full text-white"><X size={16}/></button>
                        </div>
                        <div className="absolute bottom-2 left-2 px-2 py-1 bg-emerald-500/80 rounded-lg text-[9px] font-bold text-white">Garment</div>
                      </div>
                    ) : (
                      <div className="w-full rounded-2xl border-2 border-dashed border-emerald-500/30 p-4 bg-[var(--bg-elevated)]/40 hover:border-emerald-500/60 transition-all">
                        <div className="text-center space-y-1 mb-3">
                          <div className="w-10 h-10 rounded-full bg-emerald-500/10 text-emerald-400 mx-auto flex items-center justify-center border border-emerald-500/20">
                            <Shirt size={20} />
                          </div>
                          <div className="text-xs font-bold text-white">Select Clothing Photo</div>
                          <div className="text-[10px] text-[var(--text-muted)]">PNG, JPG, WEBP supported</div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => openAssetPicker((url) => { setGarmentImage(url); setGarmentImages([url]); }, 'Select Garment Photo')}
                            className="p-2.5 rounded-xl bg-white/5 hover:bg-emerald-500/10 border border-white/10 hover:border-emerald-500/40 text-left transition-all group flex flex-col gap-1"
                          >
                            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400 group-hover:text-emerald-300">
                              <FolderHeart size={14} /> Choose from Assets
                            </div>
                            <div className="text-[9px] text-[var(--text-muted)] leading-tight">Pick saved garment</div>
                          </button>

                          <button
                            type="button"
                            onClick={() => garmentFileInputRef.current?.click()}
                            className="p-2.5 rounded-xl bg-white/5 hover:bg-teal-500/10 border border-white/10 hover:border-teal-500/40 text-left transition-all group flex flex-col gap-1"
                          >
                            <div className="flex items-center gap-1.5 text-xs font-bold text-teal-400 group-hover:text-teal-300">
                              <Upload size={14} /> Upload from Device
                            </div>
                            <div className="text-[9px] text-[var(--text-muted)] leading-tight">Browse from computer</div>
                          </button>
                        </div>
                      </div>
                    )
                  ) : (
                    /* Multiple Outfits Grid Gallery (Up to 6) */
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-2">
                        {garmentImages.map((img, idx) => (
                          <div key={idx} className="relative aspect-square rounded-xl overflow-hidden border border-emerald-500/30 group">
                            <img src={img} alt={`Outfit ${idx + 1}`} className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() => {
                                const next = garmentImages.filter((_, i) => i !== idx);
                                setGarmentImages(next);
                                if (next.length > 0) setGarmentImage(next[0]);
                                else setGarmentImage(null);
                              }}
                              className="absolute top-1 right-1 p-1 bg-rose-600/90 rounded-full text-white opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <X size={12} />
                            </button>
                            <span className="absolute bottom-1 left-1 px-1.5 py-0.5 bg-black/75 rounded text-[8px] font-bold text-emerald-300">
                              #{idx + 1}
                            </span>
                          </div>
                        ))}

                        {garmentImages.length < 6 && (
                          <button
                            type="button"
                            onClick={() => garmentFileInputRef.current?.click()}
                            className="aspect-square rounded-xl border-2 border-dashed border-emerald-500/30 flex flex-col items-center justify-center gap-1 text-emerald-400 hover:text-white hover:border-emerald-500 hover:bg-emerald-500/10 transition-all p-1"
                          >
                            <Shirt size={18} />
                            <span className="text-[10px] font-bold text-center leading-tight">Add Outfits</span>
                          </button>
                        )}
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => garmentFileInputRef.current?.click()}
                          disabled={garmentImages.length >= 6}
                          className="flex-1 py-2 px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-xs font-bold flex items-center justify-center gap-1.5 transition-all disabled:opacity-40"
                        >
                          <Upload size={14} /> Upload Multiple Files
                        </button>
                        <button
                          type="button"
                          onClick={() => openAssetPicker((url) => {
                            if (garmentImages.length < 6) {
                              const updated = [...garmentImages, url];
                              setGarmentImages(updated);
                              setGarmentImage(updated[0]);
                            }
                          }, 'Select Garment Photo')}
                          disabled={garmentImages.length >= 6}
                          className="py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 border border-white/10 text-xs font-bold flex items-center justify-center gap-1.5 transition-all disabled:opacity-40"
                        >
                          <FolderHeart size={14} /> Pick from Library
                        </button>
                      </div>
                    </div>
                  )}

                  <input
                    type="file" 
                    ref={garmentFileInputRef} 
                    hidden 
                    accept="image/*"
                    multiple={tryOnMode === 'multiple'}
                    onChange={async (e) => {
                      const files = Array.from(e.target.files || []);
                      if (files.length === 0) return;
                      try {
                        const loaded: string[] = [];
                        for (const file of files) {
                          loaded.push(await processImageFile(file));
                        }
                        if (tryOnMode === 'multiple') {
                          const combined = [...garmentImages, ...loaded].slice(0, 6);
                          setGarmentImages(combined);
                          if (combined.length > 0) setGarmentImage(combined[0]);
                          toast.success(`Loaded ${loaded.length} outfit photo(s)!`);
                        } else {
                          setGarmentImage(loaded[0]);
                          setGarmentImages([loaded[0]]);
                        }
                      } catch {
                        toast.error('Failed to process uploaded outfit images');
                      }
                      e.target.value = '';
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-widest text-[var(--text-tertiary)]">Description (Optional)</label>
                  <input
                    type="text"
                    value={garmentDescription}
                    onChange={e => setGarmentDescription(e.target.value)}
                    placeholder="e.g. Red silk evening dress"
                    className="w-full bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-xl px-3 py-3 text-sm text-white outline-none"
                  />
                </div>
              </div>
            )}

          </div>
          
          <div className="p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
            {!isProcessing && <p className="mb-2 text-xs text-[var(--text-muted)]">{(activeTool === 'video-edit' ? !sourceVideo : !sourceImage) ? (activeTool === 'video-edit' ? 'Upload a video to get started.' : 'Add a source image to get started.') : activeTool === 'face-swap' && !faceSwapFaceImage ? 'Add the replacement face image.' : activeTool === 'virtual-tryon' && (tryOnMode === 'multiple' ? garmentImages.length === 0 : !garmentImage) ? 'Add a garment image to try on.' : 'Ready to process your media.'}</p>}
            <button 
              ref={applyButton}
              onClick={
                activeTool === 'face-swap' ? handleFaceSwapExecute :
                activeTool === 'bg-remover' ? handleBgRemoveExecute :
                activeTool === 'virtual-tryon' ? handleVirtualTryOnExecute :
                activeTool === 'video-edit' ? handleVideoEditExecute :
                handleExecute
              }
              disabled={
                isProcessing || blockFaceEdit ||
                (activeTool === 'video-edit' ? !sourceVideo : !sourceImage) ||
                (activeTool === 'face-swap' && !faceSwapFaceImage) ||
                (activeTool === 'virtual-tryon' && (tryOnMode === 'multiple' ? garmentImages.length === 0 : !garmentImage))
              }
              className={`w-full py-3.5 rounded-xl font-bold flex flex-col items-center justify-center transition-all shadow-lg ${
                isProcessing || blockFaceEdit ||
                (activeTool === 'video-edit' ? !sourceVideo : !sourceImage) ||
                (activeTool === 'face-swap' && !faceSwapFaceImage) ||
                (activeTool === 'virtual-tryon' && (tryOnMode === 'multiple' ? garmentImages.length === 0 : !garmentImage))
                  ? 'bg-white/5 text-white/30 shadow-none cursor-not-allowed' 
                  : `bg-gradient-to-r ${currentToolDetails?.color} hover:brightness-110 text-white hover:scale-[1.01]`
              }`}
            >
              {isProcessing ? (
                <div className="flex items-center gap-2"><Loader2 size={18} className="animate-spin" /> Processing...</div>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <ToolIcon size={18} /> 
                    {activeTool === 'bg-remover' 
                      ? 'Remove Background' 
                      : activeTool === 'virtual-tryon' 
                        ? (tryOnMode === 'multiple' ? `Try On ${garmentImages.length || 1} Outfits` : 'Try On Outfit')
                        : activeTool === 'video-edit' 
                          ? 'Stylize Video' 
                          : 'Apply Effect'}
                  </div>
                  <span className="text-[9px] opacity-50 font-medium mt-0.5">⌘ Enter</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Viewport */}
        <div className="flex-1 bg-black overflow-hidden relative flex flex-col">
          <div className="relative flex-1 flex flex-col items-center justify-center p-6">
             {!(activeTool === 'video-edit' ? sourceVideo : sourceImage) && !resultImage && (
               <div className="text-[var(--text-tertiary)] flex flex-col items-center gap-4 opacity-50">
                  {activeTool === 'video-edit' ? <Video size={48} /> : <ImageIcon size={48} />}
                  <p>Upload a source {activeTool === 'video-edit' ? 'video' : 'image'} to begin editing</p>
               </div>
             )}
             
             {isProcessing && (activeTool === 'video-edit' ? sourceVideo : sourceImage) && !resultImage && (
               <div className="absolute inset-0 flex items-center justify-center bg-black/60 z-50">
                 <div className="flex flex-col items-center text-white drop-shadow-xl">
                   <Loader2 size={40} className="animate-spin text-[var(--accent-primary)] mb-4" />
                   <div className="px-4 py-2 bg-black/60 backdrop-blur-md rounded-full text-xs font-bold tracking-wide">
                      {activeTool === 'video-edit' ? editProgress || 'Applying AI Video Effects...' :
                       activeTool === 'virtual-tryon' ? 'Fusing Garment & Stylizing Outfit...' :
                       activeTool === 'face-swap' ? 'Swapping & Blending Identity...' :
                       activeTool === 'beautify' || (activeTool as string) === 'skin-enhancer' ? 'Enhancing Skin & Retouching Features...' :
                       activeTool === 'bg-remover' ? 'Isolating Subject & Removing Background...' :
                       'Processing AI Tool Effects...'}
                    </div>
                 </div>
               </div>
             )}

             {!(activeTool === 'video-edit') && sourceImage && !resultImage && !isProcessing && (
                <div className="relative max-w-3xl w-full h-full flex flex-col items-center justify-center gap-4">
                  <div 
                    className="relative rounded-2xl overflow-hidden border border-white/10 shadow-2xl bg-[var(--bg-elevated)] flex items-center justify-center select-none"
                    style={{ 
                      width: canvasSize.width || 'auto', 
                      height: canvasSize.height || 'auto',
                      maxHeight: '65vh',
                      maxWidth: '100%'
                    }}
                  >
                    <img 
                      ref={imageRef}
                      src={sourceImage} 
                      alt="Source image to edit" 
                      className="max-h-[65vh] max-w-full object-contain pointer-events-none"
                      onLoad={updateCanvasSize}
                    />
                    
                    {paintMaskEnabled && canvasSize.width > 0 && (
                      <div 
                        className="absolute inset-0 z-40 overflow-hidden cursor-none"
                        onMouseMove={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          setMousePos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
                        }}
                        onMouseEnter={() => setShowBrushCursor(true)}
                        onMouseLeave={() => {
                          setShowBrushCursor(false);
                          stopDrawing();
                        }}
                      >
                        <canvas
                          ref={maskCanvasRef}
                          width={canvasSize.width}
                          height={canvasSize.height}
                          className="absolute inset-0 opacity-80"
                          onMouseDown={startDrawing}
                          onMouseMove={(e) => {
                            draw(e);
                            const rect = e.currentTarget.getBoundingClientRect();
                            setMousePos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
                          }}
                          onMouseUp={stopDrawing}
                          onTouchStart={startDrawing}
                          onTouchMove={draw}
                          onTouchEnd={stopDrawing}
                        />
                        
                        {showBrushCursor && (
                          <div
                            className="absolute border border-[var(--accent-primary)] rounded-full pointer-events-none mix-blend-difference bg-[var(--accent-primary)]/20 z-50 animate-pulse"
                            style={{
                              width: brushSize,
                              height: brushSize,
                              left: mousePos.x - brushSize / 2,
                              top: mousePos.y - brushSize / 2,
                            }}
                          />
                        )}
                      </div>
                    )}
                  </div>
                  
                  {paintMaskEnabled && (
                    <p className="text-[10px] text-[var(--accent-primary)] font-bold uppercase tracking-wider bg-[var(--accent-primary)]/10 border border-[var(--accent-primary)]/20 px-3 py-1.5 rounded-full flex items-center gap-1.5">
                      <PenTool size={12} /> Paint mode active. Drag to paint regions to modify.
                    </p>
                  )}
                </div>
              )}

             {activeTool === 'video-edit' && sourceVideo && !resultImage && !isProcessing && (
                <div className="relative max-w-3xl w-full h-full flex flex-col items-center justify-center gap-4">
                  <div className="relative h-full w-full rounded-2xl overflow-hidden border border-white/20 shadow-2xl bg-[var(--bg-elevated)] flex items-center justify-center">
                    <video src={sourceVideo} controls className="max-h-[65vh] max-w-full object-contain" />
                  </div>
                </div>
              )}

             {resultImage && sourceImage && (
                <div className="relative max-w-3xl w-full h-full flex flex-col items-center justify-center gap-4">
                  <BeforeAfterSlider beforeImage={sourceImage} afterImage={resultImage} />
                  <div className="absolute bottom-4 z-30 flex gap-3">
                    <button onClick={() => setResultImage(null)} className="px-6 py-2.5 rounded-xl bg-black/80 hover:bg-black text-white font-bold backdrop-blur-xl border border-white/10 transition-colors">Discard</button>
                    <button 
                      onClick={() => {
                        nav.push({ view: 'create', subView: 'image' });
                        toast.success('Loaded image into AI Studio Editor!');
                      }} 
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[var(--accent-primary)] to-[var(--accent-primary)] hover:from-[var(--accent-primary)] hover:to-[var(--accent-primary)] text-white font-bold backdrop-blur-xl border border-white/20 shadow-lg hover:scale-105 transition-transform flex items-center gap-2"
                    >
                      <Pencil size={16} /> Edit Image
                    </button>
                    {upscaleModels.length > 0 && (
                      <button
                        onClick={async () => {
                          if (!resultImage || isUpscaling) return;
                          setIsUpscaling(true);
                          try {
                            const data = await upscaleImage(resultImage, upscaleId);
                            setResultImage(data.imageUrl);
                            setResultHistory(prev => [...prev, { imageUrl: data.imageUrl, timestamp: Date.now(), tool: '4k-enhance' }]);
                            toast.success('Image upscaled to 4K!');
                          } catch (err: any) {
                            toast.error(err.message || 'Upscale failed');
                          } finally {
                            setIsUpscaling(false);
                          }
                        }}
                        disabled={isUpscaling}
                        className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold backdrop-blur-xl border border-white/20 shadow-lg hover:scale-105 transition-transform flex items-center gap-2 disabled:opacity-50"
                      >
                        {isUpscaling ? <Loader2 size={16} className="animate-spin" /> : <ArrowUpCircle size={16} />} {isUpscaling ? 'Enhancing...' : '4K Enhance'}
                      </button>
                    )}
                    <button onClick={saveToLibrary} className={`px-6 py-2.5 rounded-xl bg-gradient-to-r ${currentToolDetails?.color} text-white font-bold backdrop-blur-xl border border-white/20 shadow-lg hover:scale-105 transition-transform flex items-center gap-2`}>
                      <Camera size={16} /> Save to Library
                    </button>
                  </div>
                </div>
              )}

              {resultImage && !sourceImage && (
                <div className="relative max-w-3xl w-full h-full flex flex-col items-center justify-center gap-4">
                  <div className="relative h-full w-full rounded-2xl overflow-hidden border border-white/20 shadow-2xl bg-[var(--bg-elevated)] flex items-center justify-center">
                    {activeTool === 'video-edit' ? (
                      <video src={resultImage} controls autoPlay loop className="max-w-full max-h-full object-contain" />
                    ) : (
                      <img src={resultImage} alt="Result" className="max-w-full max-h-full object-contain" />
                    )}
                  </div>
                  <div className="absolute bottom-4 flex gap-3">
                    <button onClick={() => setResultImage(null)} className="px-6 py-2.5 rounded-xl bg-black/80 hover:bg-black text-white font-bold backdrop-blur-xl border border-white/10 transition-colors">Discard</button>
                    {activeTool !== 'video-edit' && (
                      <button 
                        onClick={() => {
                          nav.push({ view: 'create', subView: 'image' });
                          toast.success('Loaded image into AI Studio Editor!');
                        }} 
                        className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[var(--accent-primary)] to-[var(--accent-primary)] hover:from-[var(--accent-primary)] hover:to-[var(--accent-primary)] text-white font-bold backdrop-blur-xl border border-white/20 shadow-lg hover:scale-105 transition-transform flex items-center gap-2"
                      >
                        <Pencil size={16} /> Edit Image
                      </button>
                    )}
                    {activeTool === 'video-edit' && (
                      <button
                        onClick={() => {
                          const a = document.createElement('a');
                          a.href = resultImage;
                          a.download = `stylized_video_${Date.now()}.mp4`;
                          a.target = '_blank';
                          a.click();
                        }}
                        className="px-6 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold backdrop-blur-xl border border-white/10 transition-colors flex items-center gap-2"
                      >
                        Download
                      </button>
                    )}
                    {upscaleModels.length > 0 && activeTool !== 'video-edit' && (
                      <button
                        onClick={async () => {
                          if (!resultImage || isUpscaling) return;
                          setIsUpscaling(true);
                          try {
                            const data = await upscaleImage(resultImage, upscaleId);
                            setResultImage(data.imageUrl);
                            setResultHistory(prev => [...prev, { imageUrl: data.imageUrl, timestamp: Date.now(), tool: '4k-enhance' }]);
                            toast.success('Image upscaled to 4K!');
                          } catch (err: any) {
                            toast.error(err.message || 'Upscale failed');
                          } finally {
                            setIsUpscaling(false);
                          }
                        }}
                        disabled={isUpscaling}
                        className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold backdrop-blur-xl border border-white/20 shadow-lg hover:scale-105 transition-transform flex items-center gap-2 disabled:opacity-50"
                      >
                        {isUpscaling ? <Loader2 size={16} className="animate-spin" /> : <ArrowUpCircle size={16} />} {isUpscaling ? 'Enhancing...' : '4K Enhance'}
                      </button>
                    )}
                    <button onClick={saveToLibrary} className={`px-6 py-2.5 rounded-xl bg-gradient-to-r ${currentToolDetails?.color} text-white font-bold backdrop-blur-xl border border-white/20 shadow-lg hover:scale-105 transition-transform flex items-center gap-2`}>
                      {activeTool === 'video-edit' ? <Video size={16} /> : <Camera size={16} />} Save to Library
                    </button>
                  </div>
                </div>
              )}
          </div>

          {/* Auto-Caption Panel */}
          {autoCaption && resultImage && (
            <div className="shrink-0 border-t border-white/10 bg-[#0d1117]/95 backdrop-blur-xl px-4 py-3">
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <FileText size={12} className="text-[var(--accent-primary)]" />
                  <span className="text-[10px] font-black uppercase tracking-widest text-[var(--accent-primary)]">Auto-Caption</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(autoCaption);
                      setCaptionCopied(true);
                      setTimeout(() => setCaptionCopied(false), 2000);
                      toast.success('Caption copied!');
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--accent-primary)]/20 hover:bg-[var(--accent-primary)]/30 text-[var(--accent-primary)] text-[10px] font-bold transition-colors border border-[var(--accent-primary)]/20"
                  >
                    {captionCopied ? <CheckCircle2 size={11} /> : <Copy size={11} />}
                    {captionCopied ? 'Copied!' : 'Copy'}
                  </button>
                  <button
                    onClick={() => setAutoCaption(null)}
                    className="p-1 rounded-lg text-white/30 hover:text-white/60 transition-colors"
                  >
                    <X size={12} />
                  </button>
                </div>
              </div>
              <p className="text-xs text-white/70 leading-relaxed line-clamp-3">{autoCaption}</p>
            </div>
          )}

          {/* Generation History Filmstrip */}
          {resultHistory.length > 0 && (
            <div className="shrink-0 border-t border-white/10 bg-[#0a0e17]/90 backdrop-blur-xl px-4 py-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-[var(--text-tertiary)]">History ({resultHistory.length})</span>
                <button
                  onClick={() => { setResultHistory([]); setResultImage(null); }}
                  className="text-[10px] font-bold text-rose-400 hover:text-rose-300 transition-colors uppercase tracking-wider"
                >
                  Clear All
                </button>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1 custom-scrollbar">
                {resultHistory.map((entry, idx) => (
                  <button
                    key={entry.timestamp}
                    onClick={() => setResultImage(entry.imageUrl)}
                    className={`shrink-0 w-16 h-16 rounded-xl overflow-hidden border-2 transition-all duration-200 hover:scale-105 ${
                      resultImage === entry.imageUrl
                        ? 'border-[var(--accent-primary)] shadow-[0_0_12px_rgba(231,196,119,0.4)]'
                        : 'border-white/10 hover:border-white/30'
                    }`}
                  >
                    <img src={entry.imageUrl} alt={`Result ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </>
    )}

      <AssetPickerModal
        isOpen={isAssetPickerOpen}
        onClose={() => setIsAssetPickerOpen(false)}
        onSelectAsset={(url) => {
          if (assetPickerCallback) assetPickerCallback(url);
        }}
        title={assetPickerTitle}
        acceptMediaType={assetPickerMediaType}
        currentPersona={persona}
      />
    </div>
  </div>
  );
}

// ─────────────────────────────────────────────────────
// Virtual Try-On Modal
// ─────────────────────────────────────────────────────
function VirtualTryOnModal({ persona, onClose }: { persona: Persona; onClose: () => void }) {
  const [personImage, setPersonImage] = useState<string | null>(persona.referenceImage || null);
  const [garmentImage, setGarmentImage] = useState<string | null>(null);
  const [resultImage, setResultImage] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const personRef = React.useRef<HTMLInputElement>(null);
  const garmentRef = React.useRef<HTMLInputElement>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>, setter: (v: string) => void) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => setter(ev.target?.result as string);
    reader.readAsDataURL(file);
  };

  const handleGenerate = async () => {
    if (!personImage || !garmentImage) { toast.error('Upload both a person photo and a garment photo'); return; }
    setIsGenerating(true);
    setResultImage(null);
    try {
      const result = await virtualTryOn(personImage, garmentImage);
      setResultImage(result.imageUrl);
      toast.success('Try-On complete!');
    } catch (err: any) {
      toast.error(err.message || 'Try-On failed. Check your API configuration.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm" onClick={onClose}>
        <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
          onClick={e => e.stopPropagation()}
          className="bg-[var(--bg-base)] border border-rose-500/20 rounded-3xl overflow-hidden w-full max-w-2xl shadow-2xl shadow-rose-900/20">
          <div className="flex items-center justify-between p-6 border-b border-[var(--border-subtle)]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-600 to-pink-600 flex items-center justify-center text-white"><Shirt size={20} /></div>
              <div>
                <h2 className="text-xl font-bold text-white">Virtual Try-On</h2>
                <p className="text-xs text-[var(--text-tertiary)]">Upload person + garment to preview the look</p>
              </div>
            </div>
            <button onClick={onClose} className="p-2 bg-white/5 hover:bg-white/10 rounded-xl text-white transition-colors"><X size={18} /></button>
          </div>
          <div className="p-6 space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-[10px] font-bold text-rose-300 uppercase tracking-wider block mb-2">Person / Reference Photo</label>
                <div onClick={() => personRef.current?.click()}
                  className="relative aspect-[3/4] rounded-2xl border-2 border-dashed border-rose-500/30 hover:border-rose-500/60 transition-colors cursor-pointer overflow-hidden bg-[var(--bg-elevated)] flex items-center justify-center">
                  {personImage ? <img src={personImage} className="w-full h-full object-cover" alt="Person" /> : (
                    <div className="text-center p-4"><Upload size={24} className="text-rose-400 mx-auto mb-2" /><p className="text-xs text-[var(--text-tertiary)]">Upload person photo</p></div>
                  )}
                  <input ref={personRef} type="file" accept="image/*" className="hidden" onChange={e => handleImageUpload(e, setPersonImage)} />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold text-pink-300 uppercase tracking-wider block mb-2">Garment / Outfit</label>
                <div onClick={() => garmentRef.current?.click()}
                  className="relative aspect-[3/4] rounded-2xl border-2 border-dashed border-pink-500/30 hover:border-pink-500/60 transition-colors cursor-pointer overflow-hidden bg-[var(--bg-elevated)] flex items-center justify-center">
                  {garmentImage ? <img src={garmentImage} className="w-full h-full object-cover" alt="Garment" /> : (
                    <div className="text-center p-4"><Shirt size={24} className="text-pink-400 mx-auto mb-2" /><p className="text-xs text-[var(--text-tertiary)]">Upload garment</p></div>
                  )}
                  <input ref={garmentRef} type="file" accept="image/*" className="hidden" onChange={e => handleImageUpload(e, setGarmentImage)} />
                </div>
              </div>
            </div>
            {resultImage && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl overflow-hidden border border-rose-500/20">
                <img src={resultImage} className="w-full max-h-[280px] object-contain bg-black" alt="Try-On Result" />
                <div className="bg-[var(--bg-elevated)] p-3 flex items-center justify-between">
                  <span className="text-xs text-emerald-400 font-bold">✓ Try-On Complete</span>
                  <button onClick={() => { const a = document.createElement('a'); a.href = resultImage!; a.download = 'tryon_result.png'; a.click(); }}
                    className="text-xs font-bold text-white bg-rose-600/30 hover:bg-rose-600/50 border border-rose-500/30 px-3 py-1 rounded-lg transition-colors">Download</button>
                </div>
              </motion.div>
            )}
            <button onClick={handleGenerate} disabled={isGenerating || !personImage || !garmentImage}
              className="w-full py-4 rounded-2xl font-black text-sm uppercase tracking-wider text-white bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 disabled:opacity-50 transition-all flex items-center justify-center gap-2 shadow-lg shadow-rose-500/20">
              {isGenerating ? <><Loader2 size={16} className="animate-spin" /> Generating…</> : <><Shirt size={16} /> Generate Try-On</>}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
