import type { Container } from 'pixi.js';

/** Wiederverwendbare Sprites: pro Frame von vorn vergeben, Rest unsichtbar */
export class Pool<T extends Container> {
  private items: T[] = [];
  private used = 0;
  constructor(
    private readonly parent: Container,
    private readonly create: () => T,
  ) {}
  begin(): void {
    this.used = 0;
  }
  next(): T {
    let item = this.items[this.used];
    if (!item) {
      item = this.create();
      this.items.push(item);
      this.parent.addChild(item);
    }
    this.used++;
    item.visible = true;
    return item;
  }
  end(): void {
    for (let i = this.used; i < this.items.length; i++) this.items[i]!.visible = false;
  }
}
