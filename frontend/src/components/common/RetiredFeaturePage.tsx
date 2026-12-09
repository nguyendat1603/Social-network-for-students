import React from 'react';
import { Link } from 'react-router-dom';
import { MainLayout } from '../layout/MainLayout';
import { APP_ROUTES } from '../../config/routes.config';

/** Stable destination for bookmarks and historical notification links. */
export const RetiredFeaturePage: React.FC = () => (
  <MainLayout>
    <section className="campus-page">
      <h1>Tính năng đã ngừng hỗ trợ</h1>
      <p>Chợ sinh viên và nhà ở không còn thuộc phạm vi Campus Social.</p>
      <p>Tin nhắn và lịch sử hoạt động đã có không bị xóa.</p>
      <Link to={APP_ROUTES.COURSES}>Khám phá học phần</Link>
    </section>
  </MainLayout>
);
