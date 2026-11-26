// ─── Rewards Module Types ─────────────────────────────────────────────

export type TaskStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface RewardScore {
  id: string;
  userId: string;
  weeklyPoints: number;
  weekNumber: number;
  year: number;
}

export interface TaskCompletion {
  id: string;
  rewardScoreId: string;
  taskType: string;
  pointsEarned: number;
  status: TaskStatus;
  evidenceUrl: string | null;
  completedAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  userName: string;
  weeklyPoints: number;
  tasksCompleted: number;
}

export interface RewardConfig {
  id: string;
  sellerId: string;
  topWinners: number;
  taskList: TaskDefinition[];
  prizeProducts: PrizeProduct[];
  active: boolean;
}

export interface TaskDefinition {
  id: string;
  type: string;           // 'instagram_follow' | 'instagram_like' | 'instagram_story' | 'order_completed' | 'custom_xxx'
  label: string;
  points: number;
  isBase?: boolean;
  enabled?: boolean;
  category?: 'BASE' | 'PURCHASE' | 'QUESTION';
  productIds?: string[];  // Max 3 products for PURCHASE tasks
  question?: string;      // Question text for QUESTION tasks
  options?: string[];     // Possible answers
  correctOptionIndex?: number; // Index of correct answer
  singleUse?: boolean;    // Only available once (e.g. instagram_follow)
}

export interface PrizeProduct {
  productId: string;
  productName: string;
  forRank: number;   // 1 = primer lugar, 2 = segundo, etc.
}
