/** Work is an intellectual work; Book remains the edition resource. */
export interface Work {
  id: number;
  title: string;
  normalizedTitle?: string | null;
  description?: string | null;
  subject?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  editionCount?: number | null;
}
export interface WorkInput { title: string; description?: string | null; subject?: string | null; }
