export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    limit: number;
    hasMore: boolean;
    nextCursor?: string | undefined;
    totalCount?: number | undefined;
  };
}
