import { Component, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { UpperCasePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { catchError, combineLatest, map, of, shareReplay } from 'rxjs';
import { PlateListingService } from '../../services/plate-listing.service';
import { ConversionTrackingService } from '../../services/conversion-tracking.service';
import { PlateMatch, platesLikeYours } from '../../utils/plates-like-yours';
import { normalisePlate } from '../../utils/normalise-plate';

/** Plates for sale that match the plate just valued, free listings first. */
@Component({
  selector: 'app-plates-like-yours',
  standalone: true,
  imports: [RouterLink, UpperCasePipe],
  templateUrl: './plates-like-yours.component.html',
  styleUrl: './plates-like-yours.component.scss',
})
export class PlatesLikeYoursComponent {
  registration = input.required<string>();

  private tracking = inject(ConversionTrackingService);
  private listings$ = inject(PlateListingService).getAll().pipe(
    catchError(() => of([])),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  matches = toSignal(
    combineLatest([toObservable(this.registration), this.listings$]).pipe(
      map(([registration, listings]) => platesLikeYours(registration, listings)),
    ),
    { initialValue: [] as PlateMatch[] },
  );

  plateLink(match: PlateMatch): string[] {
    return ['/plates-for-sale', normalisePlate(match.listing.plateCharacters)];
  }

  onClick(match: PlateMatch): void {
    this.tracking.valuationMatchClicked(
      normalisePlate(match.listing.plateCharacters),
      match.listing._collection ?? '',
      match.tier,
    );
  }
}
