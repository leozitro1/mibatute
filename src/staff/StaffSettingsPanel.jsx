import { ChevronDown } from 'lucide-react';
import { createElement } from 'react';
import './StaffSettingsPanel.css';

export default function StaffSettingsPanel({ title, icon, children }) {
  return <details className="staff-settings-card">
    <summary>
      {createElement(icon, { size: 18, 'aria-hidden': true })}
      <span>{title}</span>
      <ChevronDown size={17} aria-hidden="true" />
    </summary>
    <div className="staff-settings-body">{children}</div>
  </details>;
}
