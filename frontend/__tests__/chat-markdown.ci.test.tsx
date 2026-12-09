import { render } from '@testing-library/react';
import { ChatMarkdown } from '@/components/ChatMarkdown';

describe('ChatMarkdown', () => {
  it('renders bold, bullet and numbered lists, and headings without raw markers', () => {
    const { container } = render(
      <ChatMarkdown text={'## Plan\nHere is **one tip**:\n* Book early\n- Walk Alfama\n\n1. Day one\n2. Day two\n<b>not html</b>'} />,
    );
    expect(container.textContent).not.toMatch(/\*\*|##|^\* /m);
    expect(container.querySelector('strong')?.textContent).toBe('one tip');
    expect(container.querySelectorAll('ul li')).toHaveLength(2);
    expect(container.querySelectorAll('ol li')).toHaveLength(2);
    expect(container.querySelector('b')).toBeNull();
    expect(container.textContent).toContain('<b>not html</b>');
  });
});
