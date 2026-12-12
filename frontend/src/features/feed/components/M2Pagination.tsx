import React from 'react';

interface M2PaginationProps {
  page: number;
  loading: boolean;
  hasMore: boolean;
  shown: number;
  onMore: () => void;
}

export const M2Pagination: React.FC<M2PaginationProps> = ({ page, loading, hasMore, shown, onMore }) => (
  <div aria-label="Phân trang bài viết">
    {hasMore && <button type="button" disabled={loading} onClick={onMore}>{loading ? 'Đang tải…' : 'Tải thêm bài viết'}</button>}
    <span role="status">{shown} bài viết đã hiển thị{page > 1 ? ` · Trang ${page}` : ''}</span>
  </div>
);
