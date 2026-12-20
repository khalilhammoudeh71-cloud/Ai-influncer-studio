import {creditsEnabled,quoteCredits} from './studioBilling';
import type {Category} from '../shared/studioPlans';
export type GenerationKind = 'image' | 'video' | 'speech' | 'avatar' | 'analysis';

export interface GenerationQuote {
  kind: GenerationKind;
  category?:Category;
  provider: string;
  modelId?: string;
  count: number;
  providerCostUsd: number;
  providerCostMicrousd: number;
  credits: number;
  quoteSource: string;
}

function positiveNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function creditRetailValueUsd(): number {
  // $0.04 closely matches the studio's 500-credit pack ($19 / 500).
  return positiveNumber(process.env.CREDIT_RETAIL_VALUE_USD, 0.04);
}

export function generationCostMultiplier(): number {
  return positiveNumber(process.env.GENERATION_COST_MULTIPLIER, 2);
}

export function creditsFromProviderCost(providerCostUsd: number, count = 1, category:Category='image', model?:string): number {
  if(creditsEnabled())return quoteCredits(category,providerCostUsd,count,model);
  const safeCount = Math.max(1, Math.floor(count || 1));
  const safeCost = Math.max(0, Number(providerCostUsd) || 0);
  const retailCost = safeCost * generationCostMultiplier() * safeCount;
  return Math.max(1, Math.ceil(retailCost / creditRetailValueUsd()));
}

export function createGenerationQuote(input: {
  kind: GenerationKind;
  category?:Category;
  provider: string;
  modelId?: string;
  count?: number;
  providerCostUsd: number;
  quoteSource: string;
}): GenerationQuote {
  const count = Math.max(1, Math.floor(input.count || 1));
  const providerCostUsd = Math.max(0, Number(input.providerCostUsd) || 0);
  return {
    kind: input.kind,
    provider: input.provider,
    modelId: input.modelId,
    count,
    providerCostUsd,
    providerCostMicrousd: Math.round(providerCostUsd * count * 1_000_000),
    credits: creditsFromProviderCost(providerCostUsd, count,input.category??input.kind,input.modelId),
    quoteSource: input.quoteSource,
  };
}

export function speechQuote(engine:string,text:string){
  const rate=Number(process.env.SPEECH_PROVIDER_COST_PER_1000_CHARS_USD)||0.30;
  const minimum=Number(process.env.SPEECH_MINIMUM_PROVIDER_COST_USD)||0.005;
  return createGenerationQuote({kind:'speech',provider:engine,modelId:engine,
    providerCostUsd:Math.max(minimum,text.length*rate/1000),quoteSource:'character-estimate'});
}
