import { createElement } from 'react';
import { ChevronDown } from 'lucide-react';

export default function ProfileDisclosure({ title, icon, className = '', contentClassName = '', children }) {
  return <details className={`member-data-menu ${className}`}>
    <summary>
      {createElement(icon, { size: 18, 'aria-hidden': true })}
      <span>{title}</span>
      <ChevronDown className="member-data-menu-chevron" size={17} aria-hidden="true" />
    </summary>
    <div className={`member-data-menu-content ${contentClassName}`}>{children}</div>
  </details>;
}
