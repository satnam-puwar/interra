export interface FilterConfig {
  allowedSortFields: string[];
  allowedFilterFields: string[];
  defaultPage?: number;
  defaultLimit?: number;
  maxLimit?: number;
}

export interface PaginationOptions {
  page?: number;
  limit?: number;
}

export interface SortOptions {
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
}

export interface FilterOptions {
  [key: string]: unknown;
}

export interface SearchOptions {
  search?: string;
}

export type QueryOptions = PaginationOptions & SortOptions & FilterOptions & SearchOptions;

export interface ProcessedQuery {
  pagination: {
    page: number;
    limit: number;
  };
  sort?: {
    field: string;
    direction: 'asc' | 'desc';
  };
  filters: Record<string, unknown>;
}

export class QueryBuilder {
  private readonly config: FilterConfig;
  private requiredFields: Record<string, unknown> = {};

  constructor(config: FilterConfig) {
    this.config = {
      defaultPage: 1,
      defaultLimit: 20,
      maxLimit: 100,
      ...config,
    };
  }

  addRequiredField(key: string, value: unknown): QueryBuilder {
    this.requiredFields[key] = value;
    return this;
  }

  build(queryParams: QueryOptions): ProcessedQuery {
    const query: ProcessedQuery = {
      pagination: this.buildPagination(queryParams),
      filters: { ...this.requiredFields },
    };

    const sort = this.buildSort(queryParams);
    if (sort) {
      query.sort = sort;
    }

    this.buildFilters(queryParams, query);
    QueryBuilder.buildSearch(queryParams, query);

    return query;
  }

  private buildPagination(queryParams: QueryOptions): { page: number; limit: number } {
    const page = queryParams.page ?? this.config.defaultPage ?? 1;
    const limit = Math.min(
      queryParams.limit ?? this.config.defaultLimit ?? 20,
      this.config.maxLimit ?? 100,
    );

    return { page, limit };
  }

  private buildSort(
    queryParams: QueryOptions,
  ): { field: string; direction: 'asc' | 'desc' } | undefined {
    if (queryParams.sortBy == null || queryParams.sortBy === '') {
      return undefined;
    }

    if (!this.config.allowedSortFields.includes(queryParams.sortBy)) {
      throw new Error(
        `Invalid sort field: ${
          queryParams.sortBy
        }. Allowed fields: ${this.config.allowedSortFields.join(', ')}`,
      );
    }

    return {
      field: queryParams.sortBy,
      direction: queryParams.sortDir ?? 'asc',
    };
  }

  private buildFilters(queryParams: QueryOptions, query: ProcessedQuery): void {
    for (const field of this.config.allowedFilterFields) {
      const value = queryParams[field];
      if (value !== undefined && value !== null) {
        if (Array.isArray(value) && value.length > 0) {
          query.filters[field] = value;
        } else if (!Array.isArray(value)) {
          query.filters[field] = value;
        }
      }
    }
  }

  private static buildSearch(queryParams: QueryOptions, query: ProcessedQuery): void {
    if (
      queryParams.search !== undefined &&
      queryParams.search !== null &&
      queryParams.search.trim() !== ''
    ) {
      query.filters.search = queryParams.search.trim();
    }
  }
}
