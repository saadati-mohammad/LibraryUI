/** Row 187: physical branches and shelf locations (LibraryBranch / ShelfLocation). */
export interface LibraryBranch {
  id: number;
  code: string;
  name: string;
  address: string | null;
  hours: string | null;
  active: boolean | null;
}

export interface CreateLibraryBranch {
  code: string;
  name: string;
  address?: string | null;
  hours?: string | null;
}

export interface ShelfLocation {
  id: number;
  branchId?: number | null;
  code: string;
  section: string | null;
  shelf: string | null;
  rowLabel: string | null;
  columnLabel: string | null;
}

export interface CreateShelfLocation {
  code: string;
  section?: string | null;
  shelf?: string | null;
  rowLabel?: string | null;
  columnLabel?: string | null;
}
