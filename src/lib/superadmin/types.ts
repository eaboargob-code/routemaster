export type School = {
  id: string;
  name?: string;
  status?: string;
  principalUserId?: string;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  website?: string;
  phone?: string;
};

export type SchoolProfile = {
  name?: string;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  description?: string;
  website?: string;
  phone?: string;
  principalName?: string;
  principalEmail?: string;
};

export type SchoolLocation = {
  lat?: number;
  lng?: number;
  formattedAddress?: string;
};

export type Subscription = {
  plan?: string;
  status?: string;
  renewalDate?: string;
  seats?: number;
  pricePerSeat?: number;
};

export type Usage = {
  monthlyActiveUsers?: number;
  tripsThisMonth?: number;
  messagesSent?: number;
};

export type SchoolUser = {
  id: string;
  email?: string;
  role?: string;
  status?: string;
  schoolId?: string;
};
