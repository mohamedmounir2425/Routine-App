import React from 'react';
import { ClickUpCalendar } from './ClickUpCalendar';

export const GlobalCalendarPage: React.FC = () => {
  return (
    <div className="w-full">
      <ClickUpCalendar
        mode="global"
        className="h-[calc(100vh-100px)]"
      />
    </div>
  );
};
