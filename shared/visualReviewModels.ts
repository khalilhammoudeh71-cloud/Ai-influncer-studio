export interface VisualReviewModel {
  id: string;
  name: string;
  provider: 'Google' | 'WaveSpeed';
  video: boolean;
}

export interface VisualReviewSelection {
  imageReviewModelId?: string;
  videoReviewModelId?: string;
}
