import { sizedImageUrl } from '@/lib/image-service';

describe('sizedImageUrl', () => {
  const thumb = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/BeachFun.jpg/1280px-BeachFun.jpg?utm_source=x';
  it('asks Wikimedia for a smaller standard width', () => {
    expect(sizedImageUrl(thumb, 500)).toBe('https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/BeachFun.jpg/500px-BeachFun.jpg');
  });
  it('never asks for a larger thumbnail than it was given', () => {
    expect(sizedImageUrl(thumb.replace('1280px', '330px'), 960)).toBe(thumb.replace('1280px', '330px'));
  });
  it('leaves originals and other hosts alone', () => {
    const original = 'https://upload.wikimedia.org/wikipedia/commons/8/8f/Kochi_Skyline.jpg';
    expect(sizedImageUrl(original, 500)).toBe(original);
    expect(sizedImageUrl('https://example.com/a/1280px-x.jpg', 500)).toBe('https://example.com/a/1280px-x.jpg');
  });
});
