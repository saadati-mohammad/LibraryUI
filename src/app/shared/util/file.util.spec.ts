import { clampNumber, computeCropSourceRect, cropPanBounds } from './file.util';

describe('crop geometry (row 108)', () => {
  it('center-crops a wide image into a square frame at zoom 1', () => {
    const rect = computeCropSourceRect(200, 200, 400, 200, 1, 0, 0);
    expect(rect.scale).toBe(1);
    expect(rect).toMatchObject({ sx: 100, sy: 0, sw: 200, sh: 200 });
  });

  it('center-crops a tall image into a square frame at zoom 1', () => {
    const rect = computeCropSourceRect(200, 200, 200, 400, 1, 0, 0);
    expect(rect).toMatchObject({ sx: 0, sy: 100, sw: 200, sh: 200 });
  });

  it('clamps pan so the frame never leaves the image at zoom 2', () => {
    const rect = computeCropSourceRect(200, 200, 400, 200, 2, 10000, -10000);
    // scale = 2, displayed 800×400; pan clamped to (+300, -100): image pushed
    // right+up, so the visible window is the bottom-left source corner area.
    expect(rect.scale).toBe(2);
    expect(rect.sx).toBe(0);
    expect(rect.sy).toBe(100);
    expect(rect.sw).toBe(100);
    expect(rect.sh).toBe(100);
  });

  it('honours an in-range pan offset', () => {
    const rect = computeCropSourceRect(200, 200, 400, 200, 2, 100, 0);
    // imgX = (200-800)/2 + 100 = -200 → sx = 100; imgY = (200-400)/2 = -100 → sy = 50.
    expect(rect.sx).toBe(100);
    expect(rect.sy).toBe(50);
  });

  it('reports pan bounds consistent with the cover-fit', () => {
    expect(cropPanBounds(200, 200, 400, 200, 1)).toEqual({ maxX: 100, maxY: 0 });
    expect(cropPanBounds(200, 200, 400, 200, 2)).toEqual({ maxX: 300, maxY: 100 });
  });

  it('clamps numbers into range', () => {
    expect(clampNumber(5, 0, 10)).toBe(5);
    expect(clampNumber(-3, 0, 10)).toBe(0);
    expect(clampNumber(99, 0, 10)).toBe(10);
  });
});
