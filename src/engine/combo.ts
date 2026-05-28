export class ComboSystem {
  multiplier = 1;
  best = 1;
  score = 0;
  private correct = 0;
  private mistakes = 0;

  onCorrect(): void {
    this.correct += 1;
    this.multiplier += 1;
    if (this.multiplier > this.best) this.best = this.multiplier;
    this.score += 100 * this.multiplier;
  }

  onMistake(): void {
    this.mistakes += 1;
    this.multiplier = 1;
  }

  accuracy(): number {
    const total = this.correct + this.mistakes;
    return total === 0 ? 1 : this.correct / total;
  }
}
