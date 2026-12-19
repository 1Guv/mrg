import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ScrollingModule } from '@angular/cdk/scrolling';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTabsModule } from '@angular/material/tabs';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { FormsModule } from '@angular/forms';
import { BenefitCardComponent } from '../../shared/benefit-card/benefit-card.component';
import { RecentlySoldComponent } from '../../shared/recently-sold/recently-sold.component';
import { BenefitCard } from '../../models/benefit-card.model';
import { PlateListing } from '../../models/plate-listing.model';
import { PlateListingService } from '../../services/plate-listing.service';
import { Subject, Subscription, take } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { ListNowBannerComponent } from '../../shared/list-now-banner/list-now-banner.component';
import { PlateListingCardComponent } from '../../shared/plate-listing-card/plate-listing-card.component';
import { TrackClickDirective } from '../../directives/track-click.directive';
import { Firestore, addDoc, collection, serverTimestamp } from '@angular/fire/firestore';

type GridItem = PlateListing | 'sell';
const SELL_SLOT_INDEX = 3;

/** Splits items into rows of two for the grid. */
function pairs<T>(items: T[]): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));
  return rows;
}

@Component({
  selector: 'app-plates-for-sale',
  standalone: true,
  imports: [MatIconModule, MatProgressSpinnerModule, MatTabsModule, MatButtonModule, BenefitCardComponent, RecentlySoldComponent, ScrollingModule, MatFormFieldModule, MatInputModule, FormsModule, ListNowBannerComponent, TrackClickDirective, PlateListingCardComponent, RouterLink],
  templateUrl: './plates-for-sale.component.html',
  styleUrl: './plates-for-sale.component.scss'
})
export class PlatesForSaleComponent implements OnInit, OnDestroy {

  private plateListingService = inject(PlateListingService);
  private authService = inject(AuthService);
  private firestore = inject(Firestore);
  private route = inject(ActivatedRoute);

  private searchSubject = new Subject<string>();
  private searchSub?: Subscription;

  // Tab order: 0 = Sell, 1 = Buy, 2 = Sold. Buy is the default landing tab.
  selectedTabIndex = 1;
  readonly allListings = signal<PlateListing[]>([]);
  readonly searchTerm = signal('');

  // Computed so they rebuild only when the listings or the search change,
  // not on every change detection pass (scrolling, typing, mouse moves).
  readonly filteredListings = computed(() => {
    const term = this.searchTerm().trim().toLowerCase().replace(/\s/g, '');
    const available = this.allListings().filter(p => !p.isSold);
    if (!term) return available;
    return available.filter(p =>
      p.plateCharacters.toLowerCase().replace(/\s/g, '').includes(term) ||
      p.meanings?.toLowerCase().includes(term)
    );
  });

  readonly soldListings = computed(() => this.allListings().filter(p => p.isSold));

  /**
   * The Buy grid, two to a row, with a "Your plate could be here" card in the
   * fourth slot when nobody is searching.
   */
  readonly listingRows = computed(() => {
    const items: GridItem[] = [...this.filteredListings()];
    if (!this.searchTerm().trim() && items.length >= SELL_SLOT_INDEX) items.splice(SELL_SLOT_INDEX, 0, 'sell');
    return pairs(items);
  });

  readonly soldListingRows = computed(() => pairs(this.soldListings()));

  ngOnInit(): void {
    this.route.queryParams.pipe(take(1)).subscribe(params => {
      const tabIndexes: Record<string, number> = { sell: 0, buy: 1, sold: 2 };
      this.selectedTabIndex = tabIndexes[params['tab']] ?? 1;
    });
    this.searchSub = this.searchSubject.pipe(
      debounceTime(1000),
      distinctUntilChanged()
    ).subscribe(term => {
      if (term.length >= 2) {
        this.recordSearch(term);
      }
    });
  }

  ngOnDestroy(): void {
    this.searchSub?.unsubscribe();
  }

  onSearchChange(value: string): void {
    this.searchTerm.set(value);
    const normalized = value.trim().toLowerCase().replace(/\s/g, '');
    this.searchSubject.next(normalized);
  }

  private recordSearch(term: string): void {
    this.authService.currentUser$.pipe(take(1)).subscribe(user => {
      addDoc(collection(this.firestore, 'buyer_searches'), {
        term,
        resultsCount: this.filteredListings().length,
        searchedAt: serverTimestamp(),
        userId: (user as any)?.uid ?? null,
      });
    });
  }

  trackRow(index: number): number {
    return index;
  }


  readonly listingFee = this.plateListingService.listingFee;

  constructor() {
    this.plateListingService.getAll().pipe(takeUntilDestroyed()).subscribe(listings => {
      this.allListings.set(listings);
    });
  }

  comingSoonItems: BenefitCard[] = [
    {
      icon: 'gavel',
      title: 'Add your plate to an auction',
      description: 'Let buyers bid on your plate for the best possible price.',
      backgroundColor: '#f5f5f5',
      comingSoon: true
    },
    {
      icon: 'campaign',
      title: 'Social media promotion',
      description: "We'll promote your plate across Facebook, Instagram and TikTok to maximise your enquiries.",
      backgroundColor: '#f5f5f5',
      comingSoon: true
    }
  ];

  benefits: BenefitCard[] = [
    {
      icon: 'payments',
      title: 'Free to list',
      description: `Pay £${this.plateListingService.listingFee} once, only when your first buyer messages you.`,
      backgroundColor: '#e8f0fe',
      button: true,
      buttonName: 'List my plate free',
      buttonLink: '/list-plate'
    },
    {
      icon: 'schedule',
      title: 'Listed until sold',
      description: 'Your plate stays live until it finds a buyer.',
      backgroundColor: '#e0f7f7',
      button: true,
      buttonName: "Let's go",
      buttonLink: '/list-plate'
    },
    {
      icon: 'bar_chart',
      title: 'Live statistics',
      description: 'See views and engagement on your listing in real time.',
      backgroundColor: '#f3e5f5'
    },
    {
      icon: 'auto_awesome',
      title: 'Free instant valuation',
      description: "Know your plate's worth before you list — valued in seconds.",
      backgroundColor: '#e8f5e9',
      button: true,
      buttonName: 'Value my plate',
      buttonLink: '/'
    },
    {
      icon: 'groups',
      title: 'Reach serious buyers',
      description: 'Every visitor is already interested in plates — no tyre kickers, just genuine enquiries.',
      backgroundColor: '#fff8e1'
    },
    {
      icon: 'trending_up',
      title: 'Top search visibility',
      description: 'We rank at the top for "automated number plate valuation UK" — your plate gets seen by the right people.',
      backgroundColor: '#fce4ec'
    },
    {
      icon: 'dashboard',
      title: 'Manage your plates with us',
      description: 'Use our plate dashboard to manage your plate. There is no pressure to pay for a listing, however we can remind you of renewing your retention documents.',
      backgroundColor: '#e3f2fd',
      button: true,
      buttonName: 'Add now',
      buttonLink: '/list-plate'
    }
  ];
}
