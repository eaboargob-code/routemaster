import { render, screen } from '@testing-library/react';
import NavPage from '@/app/nav/page';

describe('NavPage', () => {
  it('renders navigation page', () => {
    render(<NavPage />);
    
    expect(screen.getByText('Navigation')).toBeInTheDocument();
    expect(screen.getByText('Navigation functionality will be implemented here.')).toBeInTheDocument();
  });

  it('has proper structure', () => {
    render(<NavPage />);
    
    const container = screen.getByText('Navigation').closest('.container');
    expect(container).toBeInTheDocument();
  });
});