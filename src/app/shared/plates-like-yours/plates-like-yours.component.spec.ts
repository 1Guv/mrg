import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { PlatesLikeYoursComponent } from './plates-like-yours.component';
import { PlateListingService } from '../../services/plate-listing.service';
import { ConversionTrackingService } from '../../services/conversion-tracking.service';
import { PlateListing } from '../../models/plate-listing.model';

function listing(plate: string, over: Partial<PlateListing> = {}): PlateListing {
  return { plateCharacters: plate, askingPrice: '1500', isSold: false, ...over } as PlateListing;
}

describe('PlatesLikeYoursComponent', () => {
  let fixture: ComponentFixture<PlatesLikeYoursComponent>;
  let tracking: jasmine.SpyObj<ConversionTrackingService>;

  async function setup(all$: Observable<PlateListing[]>, registration = 'S1NGH') {
    tracking = jasmine.createSpyObj('ConversionTrackingService', ['valuationMatchClicked']);
    await TestBed.configureTestingModule({
      imports: [PlatesLikeYoursComponent],
      providers: [
        provideRouter([]),
        { provide: PlateListingService, useValue: { getAll: () => all$ } },
        { provide: ConversionTrackingService, useValue: tracking },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(PlatesLikeYoursComponent);
    fixture.componentRef.setInput('registration', registration);
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const links = () => Array.from(el().querySelectorAll<HTMLAnchorElement>('.similar-plates a'));

  it('shows up to 4 matches linking to their plate pages', async () => {
    await setup(of(['A51NGH', 'B51NGH', 'C51NGH', 'D51NGH', 'E 51NGH'].map(p => listing(p))));
    expect(el().textContent).toContain('Plates for sale like yours');
    expect(links().length).toBe(4);
    expect(links()[0].getAttribute('href')).toBe('/plates-for-sale/A51NGH');
    expect(links()[0].textContent).toContain('A51NGH');
    expect(links()[0].textContent).toContain('£1500');
    expect(el().querySelector('a.see-all')?.getAttribute('href')).toBe('/plates-for-sale');
  });

  it('renders nothing when there are no matches', async () => {
    await setup(of([listing('ZZ99ZZZ')]));
    expect(el().textContent).not.toContain('Plates for sale like yours');
  });

  it('renders nothing when listings fail to load', async () => {
    await setup(throwError(() => new Error('offline')));
    expect(el().textContent).not.toContain('Plates for sale like yours');
  });

  it('tracks a click on a match', async () => {
    await setup(of([listing('MR51NGH', { _collection: 'plate-listings-new' })]));
    links()[0].click();
    expect(tracking.valuationMatchClicked).toHaveBeenCalledWith('MR51NGH', 'plate-listings-new', 1);
  });

  it('recomputes when the registration changes', async () => {
    await setup(of([listing('MR51NGH'), listing('KAUR1')]));
    expect(links().map(a => a.textContent)).toEqual([jasmine.stringContaining('MR51NGH')]);
    fixture.componentRef.setInput('registration', 'K4URX');
    fixture.detectChanges();
    expect(links().map(a => a.textContent)).toEqual([jasmine.stringContaining('KAUR1')]);
  });
});
