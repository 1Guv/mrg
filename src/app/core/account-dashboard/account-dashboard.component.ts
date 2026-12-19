import { Component, OnDestroy, OnInit, effect, inject, signal } from '@angular/core';
import { CommonModule, DatePipe, UpperCasePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatTabsModule } from '@angular/material/tabs';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { MessagesInboxComponent } from '../../shared/messages-inbox/messages-inbox.component';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { catchError, combineLatest, map, of, Subscription, switchMap } from 'rxjs';
import { PlateListingService } from '../../services/plate-listing.service';
import { PlateListing } from '../../models/plate-listing.model';
import { toObservable } from '@angular/core/rxjs-interop';
import { UserAccountDetailsComponent } from '../user-account-details/user-account-details.component';
import { ValuationService } from '../../services/valuation.service';
import { NumberPlateType, RegValuation } from '../../models/reg.model';
import { AccountDashboardValuationComponent } from '../account-dashboard-valuation/account-dashboard-valuation.component';
import { NumberPlateFormService } from '../../services/number-plate-form.service';
import { AdminComponent } from '../admin/admin.component';
import { VouchersAdminComponent } from '../admin/vouchers-admin/vouchers-admin.component';
import { MatTableModule } from '@angular/material/table';
import { AdminService, AutoValuation, BuyerSearch, NudgeQueueEntry, PlateSearch, PlateValuationMessage, UserProfile, ValuationFeedback } from '../../services/admin.service';
import { AdminsService } from '../../services/admins.service';
import { MeComponent } from '../me/me.component';
import { ADMIN_INBOX_EMAIL, SellerEnquiryService, SellerEnquiry } from '../../services/seller-enquiry.service';
import { PayPerEnquiryService } from '../../services/pay-per-enquiry.service';
import { ConversionTrackingService } from '../../services/conversion-tracking.service';
import { LISTING_FEE } from '../../constants/listing-fee';

@Component({
  selector: 'app-account-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    UpperCasePipe,
    MatButtonModule,
    MatTabsModule,
    MatTableModule,
    RouterModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    UserAccountDetailsComponent,
    AccountDashboardValuationComponent,
    AdminComponent,
    VouchersAdminComponent,
    MeComponent,
    MessagesInboxComponent
  ],
  templateUrl: './account-dashboard.component.html',
  styleUrl: './account-dashboard.component.scss'
})
export class AccountDashboardComponent implements OnInit, OnDestroy {

  currentUser$ = signal({});
  subs = new Subscription();

  private valuationService = inject(ValuationService);
  private adminService = inject(AdminService);
  private adminsService = inject(AdminsService);
  private numberPlateFormService = inject(NumberPlateFormService);
  private sellerEnquiryService = inject(SellerEnquiryService);
  private payPerEnquiry = inject(PayPerEnquiryService);
  private tracking = inject(ConversionTrackingService);
  private route = inject(ActivatedRoute);

  readonly listingFee = LISTING_FEE;
  /** Opened from an enquiry email or after paying, so start on Messages. */
  /** The tab named in ?tab=, from the header's icon or an emailed link. */
  openTab = '';
  /** Plate just unlocked, from the Stripe success redirect. */
  unlockedPlate = '';
  unlockingId = signal<string | null>(null);
  unlockError = signal('');

  valuations$ = signal<RegValuation[]>([]);
  plateSearches$ = signal<PlateSearch[]>([]);
  autoValuations$ = signal<AutoValuation[]>([]);
  users$ = signal<UserProfile[]>([]);
  feedback$ = signal<ValuationFeedback[]>([]);
  plateMessages$ = signal<PlateValuationMessage[]>([]);
  sellerEnquiries$ = signal<SellerEnquiry[]>([]);
  buyerEnquiries$ = signal<SellerEnquiry[]>([]);
  myListings$ = signal<PlateListing[]>([]);
  nudgeQueue$ = signal<NudgeQueueEntry[]>([]);
  buyerSearches$ = signal<BuyerSearch[]>([]);
  listingForms = new Map<string, FormGroup>();
  savingListingId = signal<string | null>(null);
  saveError = signal(new Map<string, string>());
  nudgeQueueColumns = ['email', 'registration', 'emailValid', 'nextSendAt', 'lastSentAt', 'sendCount', 'unsubscribed'];

  private plateListingService = inject(PlateListingService);
  private fb = inject(FormBuilder);

  private adminUids$ = toObservable(this.adminsService.adminUids);

  private hasLoadedUsers = false;

  constructor(
    private router: Router,
    private authService: AuthService
  ) {
    effect(() => {
      const uid = (this.currentUser$() as any)?.uid;
      if (uid && this.adminsService.isAdmin(uid) && !this.hasLoadedUsers) {
        this.hasLoadedUsers = true;
        this.subs.add(
          this.adminService.getAuthUsers().subscribe((users) => this.users$.set(users))
        );
      }
    });
  }

  ngOnInit() {
    this.numberPlateFormService.triggerReset();

    const params = this.route.snapshot.queryParamMap;
    // The header's messages icon can link here while the dashboard is open.
    this.subs.add(this.route.queryParamMap.subscribe(p => this.openTab = p.get('tab') ?? ''));
    this.unlockedPlate = params.get('unlocked') ?? '';
    const sessionId = params.get('session_id');
    // GA4 drops repeat purchases with the same transaction_id, so a reload is safe
    if (this.unlockedPlate && sessionId) this.tracking.listingPurchased(sessionId, LISTING_FEE);

    this.subs.add(
      this.authService.currentUser$
        .pipe(map((user: any) => this.currentUser$.set(user)))
        .subscribe()
    );

    this.subs.add(
      this.valuationService
        .getValuations()
        .pipe(map((valuations: RegValuation[]) => this.valuations$.set([...valuations].reverse())))
        .subscribe()
    );

    this.subs.add(
      combineLatest([this.authService.currentUser$, this.adminUids$]).pipe(
        switchMap(([user, adminUids]) => adminUids.includes((user as any)?.uid)
          ? this.adminService.getPlateSearches().pipe(
              catchError((err) => { console.error('Firestore error loading plate searches:', err); return of([] as PlateSearch[]); })
            )
          : of([] as PlateSearch[]))
      ).subscribe((searches) => this.plateSearches$.set(searches))
    );

    this.subs.add(
      combineLatest([this.authService.currentUser$, this.adminUids$]).pipe(
        switchMap(([user, adminUids]) => adminUids.includes((user as any)?.uid)
          ? this.adminService.getAutoValuations().pipe(
              catchError((err) => { console.error('Firestore error loading auto valuations:', err); return of([] as AutoValuation[]); })
            )
          : of([] as AutoValuation[]))
      ).subscribe((valuations) => this.autoValuations$.set(valuations))
    );

    this.subs.add(
      combineLatest([this.authService.currentUser$, this.adminUids$]).pipe(
        switchMap(([user, adminUids]) => adminUids.includes((user as any)?.uid)
          ? this.adminService.getNudgeQueue().pipe(
              catchError((err) => { console.error('Firestore error loading nudge queue:', err); return of([] as NudgeQueueEntry[]); })
            )
          : of([] as NudgeQueueEntry[]))
      ).subscribe((entries) => this.nudgeQueue$.set(entries))
    );

    this.subs.add(
      combineLatest([this.authService.currentUser$, this.adminUids$]).pipe(
        switchMap(([user, adminUids]) => adminUids.includes((user as any)?.uid)
          ? this.adminService.getBuyerSearches().pipe(
              catchError((err) => { console.error('Firestore error loading buyer searches:', err); return of([] as BuyerSearch[]); })
            )
          : of([] as BuyerSearch[]))
      ).subscribe((searches) => this.buyerSearches$.set(searches))
    );

    this.subs.add(
      combineLatest([this.authService.currentUser$, this.adminUids$]).pipe(
        switchMap(([user, adminUids]) => adminUids.includes((user as any)?.uid)
          ? this.adminService.getFeedback().pipe(
              catchError((err) => { console.error('Firestore error loading feedback:', err); return of([] as ValuationFeedback[]); })
            )
          : of([] as ValuationFeedback[]))
      ).subscribe((feedback) => this.feedback$.set(feedback))
    );

    this.subs.add(
      combineLatest([this.authService.currentUser$, this.adminUids$]).pipe(
        switchMap(([user, adminUids]) => adminUids.includes((user as any)?.uid)
          ? this.adminService.getPlateValuationMessages().pipe(
              catchError((err) => { console.error('Firestore error loading plate messages:', err); return of([] as PlateValuationMessage[]); })
            )
          : of([] as PlateValuationMessage[]))
      ).subscribe((messages) => this.plateMessages$.set(messages))
    );

    this.subs.add(
      combineLatest([
        this.authService.currentUser$,
        this.adminUids$
      ]).pipe(
        switchMap(([user, adminUids]) => {
          const uid = (user as any)?.uid;
          const email = (user as any)?.email;
          if (!email) return of([] as SellerEnquiry[]);
          const queryEmail = uid && adminUids.includes(uid) ? ADMIN_INBOX_EMAIL : email;
          return this.sellerEnquiryService.getEnquiriesForSeller(queryEmail);
        })
      ).subscribe(enquiries => this.sellerEnquiries$.set(enquiries))
    );

    this.subs.add(
      this.authService.currentUser$.pipe(
        switchMap((user: any) => user?.uid
          ? this.sellerEnquiryService.getEnquiriesForBuyer(user.uid).pipe(
              catchError((err) => { console.error('Firestore error loading sent enquiries:', err); return of([] as SellerEnquiry[]); })
            )
          : of([] as SellerEnquiry[]))
      ).subscribe(enquiries => this.buyerEnquiries$.set(enquiries))
    );

    this.subs.add(
      this.authService.currentUser$.pipe(
        switchMap(user => {
          const uid = (user as any)?.uid;
          if (!uid) return of([] as PlateListing[]);
          return this.plateListingService.getMyListings(uid);
        })
      ).subscribe(listings => {
        this.myListings$.set(listings);
        // Prune forms for listings that no longer exist
        const currentIds = new Set(listings.map(l => String(l.id)));
        for (const key of this.listingForms.keys()) {
          if (!currentIds.has(key)) {
            this.listingForms.delete(key);
          }
        }
        listings.forEach(l => {
          const id = String(l.id);
          if (!this.listingForms.has(id)) {
            this.listingForms.set(id, this.fb.group({
              askingPrice: [l.askingPrice, [Validators.required, Validators.min(1)]],
              meanings: [l.meanings ?? ''],
            }));
          }
        });
      })
    );
  }

  get currentValuations(): RegValuation[] {
    return this.valuations$().filter(v => v.type === NumberPlateType.Current);
  }

  get prefixValuations(): RegValuation[] {
    return this.valuations$().filter(v => v.type === NumberPlateType.Prefix);
  }

  get suffixValuations(): RegValuation[] {
    return this.valuations$().filter(v => v.type === NumberPlateType.Suffix);
  }

  get datelessValuations(): RegValuation[] {
    return this.valuations$().filter(v => v.type === NumberPlateType.Dateless);
  }

  get isAdmin(): boolean {
    return this.adminsService.isAdmin((this.currentUser$() as any)?.uid);
  }

  async signOut(): Promise<void> {
    await this.authService.logout();
    await this.router.navigateByUrl('/login');
  }

  /** Pay once to unlock every enquiry on the listing this one is about. */
  async onUnlock(enquiry: SellerEnquiry): Promise<void> {
    const listingId = String(enquiry.plateId);
    this.unlockingId.set(listingId);
    this.unlockError.set('');
    try {
      const url = await this.payPerEnquiry.createUnlockSession(listingId);
      this.tracking.unlockStarted(LISTING_FEE);
      window.location.href = url;
    } catch {
      this.unlockError.set('Something went wrong. Please try again.');
      this.unlockingId.set(null);
    }
  }

  getListingForm(listing: PlateListing): FormGroup {
    return this.listingForms.get(String(listing.id))!;
  }

  async saveListing(listing: PlateListing): Promise<void> {
    const form = this.getListingForm(listing);
    if (!form || form.invalid) return;
    const id = String(listing.id);
    this.savingListingId.set(id);
    const errors = new Map(this.saveError());
    errors.delete(id);
    this.saveError.set(errors);
    try {
      await this.plateListingService.updateListing(id, {
        askingPrice: String(form.value.askingPrice),
        meanings: form.value.meanings ?? '',
      }, listing._collection);
      form.markAsPristine();
    } catch {
      const errs = new Map(this.saveError());
      errs.set(id, 'Failed to save. Please try again.');
      this.saveError.set(errs);
    } finally {
      this.savingListingId.set(null);
    }
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }
}
