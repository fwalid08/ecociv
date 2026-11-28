export type CityId = 'greenfield' | 'ironvale' | 'porttown';
export type OwnerKind = 'player' | 'ai';
export type PlayMode = 'entrepreneur' | 'government';
export type EntrepreneurTier = 'zero' | 'starter' | 'tycoon';

export type Sex = 'male' | 'female';
export type LifeStage = 'baby' | 'child' | 'teen' | 'adult' | 'elder';
export type EducationLevel = 'none' | 'primary' | 'secondary' | 'vocational' | 'university';
export type MaritalStatus = 'single' | 'married' | 'widowed';
export type CitizenActivity =
  | 'home'
  | 'travelling'
  | 'working'
  | 'shopping'
  | 'idle'
  | 'school'
  | 'college'
  | 'playing'
  | 'leisure'
  | 'vacation'
  | 'reporting';
export type TravelPurpose =
  | 'home'
  | 'work'
  | 'school'
  | 'college'
  | 'shopping'
  | 'leisure'
  | 'vacation'
  | 'play'
  | 'report';
export type CommuteMode = 'walk' | 'car' | 'bus';
export type ComplaintKind = 'food' | 'goods' | 'housing' | 'jobs' | 'school' | 'safety';
export type CityVehicleKind = 'car' | 'bus' | 'van' | 'truck';

export type ProductId =
  | 'wheat'
  | 'vegetable'
  | 'milk'
  | 'meat'
  | 'flour'
  | 'bread'
  | 'ore'
  | 'wood'
  | 'steel'
  | 'lumber'
  | 'tools'
  | 'goods'
  | 'fish';

export type BuildingType =
  | 'house'
  | 'house_mid'
  | 'house_high'
  | 'apartment'
  | 'school'
  | 'university'
  | 'hospital'
  | 'police'
  | 'fire_station'
  | 'military'
  | 'power_substation'
  | 'farm'
  | 'ranch'
  | 'mill'
  | 'bakery'
  | 'sawmill'
  | 'steelmill'
  | 'workshop'
  | 'factory'
  | 'fishery'
  | 'warehouse'
  | 'market'
  | 'shop'
  | 'coffee'
  | 'bank'
  | 'government'
  | 'park';

export type BuildingCategory = 'residential' | 'agriculture' | 'industry' | 'commerce' | 'civic' | 'logistics';

export interface ProductDef {
  id: ProductId;
  name: string;
  short: string;
  icon: string;
  color: string;
  basePrice: number;
  category: 'food' | 'raw' | 'intermediate' | 'goods';
  /** units per citizen per day */
  perCapita: number;
  describedAs: string;
}

export interface Recipe {
  inputs: Partial<Record<ProductId, number>>;
  outputs: Partial<Record<ProductId, number>>;
}

export interface BuildingDef {
  type: BuildingType;
  name: string;
  desc: string;
  category: BuildingCategory;
  cost: number;
  opexDay: number;
  jobs: number;
  housing: number;
  recipe?: Recipe;
  /** footprint in cells: 1 = 1x1, 2 = 2x2 (legacy max dimension) */
  size: number;
  /** footprint width in cells (defaults to size) */
  w?: number;
  /** footprint depth in cells (defaults to size) */
  d?: number;
  /** optional removed corner cells [dx, dz] for irregular plots */
  cut?: Array<[number, number]>;
  /** housing tier for residential buildings */
  tier?: 'low' | 'mid' | 'high';
  terrain: 'grass' | 'wateredge';
  icon: string;
  /** visual palette */
  palette: { wall: string; roof: string; trim: string };
  constructionHours: number;
}

export interface Citizen {
  id: string;
  name: string;
  /** first name + family name; familyName is the nasab */
  familyName: string;
  /** lineage label such as "bin Adi Pratama" preserved across generations */
  nasab: string;
  fatherName?: string;
  motherName?: string;
  sex: Sex;
  age: number;
  lifeStage: LifeStage;
  cityId: CityId;
  householdId: string;
  homeId: string | null;
  homeTenure: 'none' | 'rent' | 'own';
  jobId: string | null;
  schoolId: string | null;
  education: EducationLevel;
  student: boolean;
  retired: boolean;
  maritalStatus: MaritalStatus;
  spouseId: string | null;
  courtingPartnerId?: string | null;
  courtingDays?: number;
  parentIds: string[];
  childrenIds: string[];
  birthDay: number;
  lifespan: number;
  wage: number;
  money: number;
  vehicleId: string | null;
  commuteMode: CommuteMode;
  purpose: TravelPurpose;
  destinationId: string | null;
  travelReason: string;
  /** game hour when the current trip should be over */
  travelUntil: number;
  activity: CitizenActivity;
  happiness: number;
  foodSatisfaction: number;
  goodsSatisfaction: number;
  housingSatisfaction: number;
  unhappyDays: number;
  arrivalDay: number;
  pregnancyDueDay: number | null;
  lastComplaintDay: number;
  isPlayerCharacter?: boolean;
  idNumber?: string;
  idVerified?: boolean;
}

export interface Household {
  id: string;
  cityId: CityId;
  familyName: string;
  memberIds: string[];
  homeId: string | null;
  ownsHome: boolean;
  savings: number;
  vehicleIds: string[];
  foundedDay: number;
}

export interface CityVehicle {
  id: string;
  cityId: CityId;
  kind: CityVehicleKind;
  /** household id, or 'city' for public buses / service vehicles */
  ownerId: string;
  homeBuildingId: string | null;
  driverCitizenId?: string | null;
  purpose?: TravelPurpose | 'parked' | 'transit';
  destinationBuildingId?: string | null;
  passengerIds?: string[];
  statusLabel?: string;
  color: string;
  plate: string;
  label: string;
  value: number;
  trips: number;
  fuel: number;
}

export interface Complaint {
  id: string;
  cityId: CityId;
  citizenId: string;
  householdId: string;
  kind: ComplaintKind;
  text: string;
  day: number;
  status: 'open' | 'addressed' | 'resolved';
  addressedDay?: number;
}

export interface HousingListing {
  id: string;
  cityId: CityId;
  buildingId: string;
  sellerId: string;
  price: number;
  reservedBy: string | null;
  listedDay: number;
}

export interface PublicContract {
  id: string;
  cityId: CityId;
  kind: 'housing' | 'school' | 'jobs' | 'food' | 'goods' | 'safety';
  contractorId: string;
  budget: number;
  status: 'open' | 'active' | 'done';
  day: number;
  note: string;
  buildingType?: BuildingType;
  targetHouseholdId?: string | null;
  buildingId?: string | null;
}

export interface Building {
  id: string;
  cityId: CityId;
  type: BuildingType;
  name: string;
  gx: number;
  gz: number;
  ownerId: string;
  progress: number;
  workers: string[];
  revenueToday: number;
  expensesToday: number;
  profitToday: number;
  revenueTotal: number;
  expensesTotal: number;
  outputToday: number;
  utilization: number;
  status: 'construction' | 'operating' | 'idle';
  priceAdjust: number;
  lastProduction: Partial<Record<ProductId, number>>;
  /** household that lives here (rented or owned) */
  householdId?: string | null;
  /** household waiting for a government housing unit */
  reservedHouseholdId?: string | null;
}

export interface Company {
  id: string;
  name: string;
  cityId: CityId;
  sector: 'agriculture' | 'industry' | 'commerce' | 'finance' | 'logistics' | 'construction';
  isPlayer: boolean;
  cash: number;
  revenueToday: number;
  expensesToday: number;
  profitToday: number;
  revenueTotal: number;
  expensesTotal: number;
  priceAdjust: number;
  productionTarget: number;
  color: string;
}

export type CellKind = 'grass' | 'road' | 'sidewalk' | 'water' | 'plaza';
export type RoadKind = 'dirt' | 'asphalt' | 'freight' | 'overpass';
export type GroundRoadKind = 'dirt' | 'asphalt' | 'freight';

export interface OverpassSpec {
  axis: 'x' | 'z';
  /** Grid coordinate perpendicular to travel (row gz if axis==='x', col gx if axis==='z') */
  pos: number;
  /** Start and end grid indices inclusive along the travel axis */
  start: number;
  end: number;
}

export interface CityLayout {
  roadsX: number[];
  roadsZ: number[];
  roadsXKinds?: Record<number, GroundRoadKind>;
  roadsZKinds?: Record<number, GroundRoadKind>;
  overpass?: OverpassSpec | null;
  water: Array<{ gx: number; gz: number }>;
  plaza: Array<{ gx: number; gz: number }>;
  theme: {
    grass: string;
    grassAlt: string;
    dirt: string;
    waterDeep: string;
    waterShallow: string;
    skyDay: string;
    skyNight: string;
    fog: string;
    groundBase: string;
  };
  riverLabel?: string;
  /** random seed offset for environment decoration */
  seed: number;
}

export type PermitPolicyMode = 'auto' | 'review';
export type ImmigrationPolicyMode = 'open' | 'review' | 'closed';
export type PermitKind = 'building' | 'business' | 'identity' | 'residence';

export interface CityPolicies {
  buildingPermit: PermitPolicyMode;
  businessPermit: PermitPolicyMode;
  identityPolicy: PermitPolicyMode;
  immigrationPolicy: ImmigrationPolicyMode;
  allowIndustrialNearHomes: boolean;
  restrictedZones: string[];
}

export interface PermitRequest {
  id: string;
  cityId: CityId;
  kind: PermitKind;
  applicantName: string;
  applicantId?: string;
  title: string;
  detail: string;
  day: number;
  status: 'pending' | 'approved' | 'rejected';
  buildingType?: BuildingType;
  gx?: number;
  gz?: number;
  zoneId?: string;
  zoneName?: string;
  roadKind?: RoadKind;
  ownerId?: string;
  companyName?: string;
  sector?: Company['sector'];
  capital?: number;
  citizenAge?: number;
  citizenSex?: Sex;
  citizenEducation?: EducationLevel;
  citizenSavings?: number;
  householdFamily?: string;
  decisionNote?: string;
}

export interface CityState {
  id: CityId;
  name: string;
  tagline: string;
  kind: 'agriculture' | 'industry' | 'trade';
  population: number;
  employment: number;
  unemployment: number;
  satisfaction: number;
  foodSatisfaction: number;
  goodsSatisfaction: number;
  stock: Record<ProductId, number>;
  ownedStock: Record<ProductId, Record<string, number>>;
  prices: Record<ProductId, number>;
  openPrices: Record<ProductId, number>;
  priceHistory: Record<ProductId, number[]>;
  demand: Record<ProductId, number>;
  buildings: Record<string, Building>;
  citizens: Citizen[];
  budget: number;
  taxIncomeToday: number;
  taxExpenseToday: number;
  taxRateResidential: number;
  taxRateBusiness: number;
  subsidy: number;
  warehouseCapacity: number;
  history: Array<{ day: number; population: number; gdp: number; satisfaction: number }>;
  layout: CityLayout;
  grid: CellKind[][];
  gdpToday: number;
  tradeVolume: number;
  priceBias: Partial<Record<ProductId, number>>;
  complaints: Complaint[];
  housingListings: HousingListing[];
  contracts: PublicContract[];
  birthsToday: number;
  deathsToday: number;
  marriagesToday: number;
  graveyard: number;
  policies: CityPolicies;
  permits: PermitRequest[];
}

export interface Shipment {
  id: string;
  productId: ProductId;
  qty: number;
  from: CityId;
  to: CityId;
  buyPrice: number;
  transportCost: number;
  totalCost: number;
  departTime: number;
  arriveTime: number;
  status: 'transit' | 'delivered';
  ownerId: string;
}

export interface Loan {
  id: string;
  principal: number;
  remaining: number;
  rateAnnual: number;
  payment: number;
  nextPayment: number;
  termDays: number;
  startedAt: number;
}

export interface PlayerState {
  name: string;
  mode: PlayMode;
  startTier: EntrepreneurTier;
  citizenId: string | null;
  cityId: CityId;
  cash: number;
  companyId: string;
  activeCompanyId: string;
  xp: number;
  level: number;
  totalProfit: number;
}

export interface WorldState {
  version: number;
  time: number; // hours since day 1 00:00
  startTime: number;
  player: PlayerState;
  companies: Record<string, Company>;
  households: Record<string, Household>;
  vehicles: CityVehicle[];
  cities: Record<CityId, CityState>;
  shipments: Shipment[];
  loans: Loan[];
  activeCityId: CityId;
  log: Array<{ id: string; time: number; text: string; kind: 'info' | 'good' | 'bad' }>;
  lastDay: number;
  settings: { shadows: boolean; quality: 'high' | 'medium' | 'low'; cameraSpeed: number };
}

export interface BuildingQuote {
  def: BuildingDef;
  totalCost: number;
  affordable: boolean;
  valid: boolean;
  reason: string;
}
