import axios, { AxiosInstance } from 'axios';

const API_BASE_URL = 'https://ampere.prod.thunder.chargee.io/api/v2';

export interface LoginResponse {
  accessToken: string;
}

export interface Group {
  uuid: string;
  key: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  assignedAt: string;
  isActive: boolean;
}

export interface GroupsResponse {
  meta: {
    total: number;
    offset: number;
  };
  results: Group[];
}

export interface Sparky {
  uuid: string;
  serialNumber: string;
  boxCode: string;
}

export interface Address {
  uuid: string;
  sparky: Sparky;
  createdAt: string;
  updatedAt: string;
}

export interface AddressesResponse {
  meta: {
    total: number;
    offset: number;
  };
  results: Address[];
}

export interface EnergyDataPoint {
  time: string;
  meterNumber: string;
  delivery: number;
  return: number;
}

export type EnergyDataResponse = EnergyDataPoint[];

class ChargeeApiClient {
  private axiosInstance: AxiosInstance;
  private accessToken: string | null = null;

  constructor() {
    this.axiosInstance = axios.create({
      baseURL: API_BASE_URL,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Load token from localStorage on initialization
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('chargee_access_token');
      if (token) {
        this.setAccessToken(token);
      }
    }
  }

  setAccessToken(token: string) {
    this.accessToken = token;
    this.axiosInstance.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    if (typeof window !== 'undefined') {
      localStorage.setItem('chargee_access_token', token);
    }
  }

  clearAccessToken() {
    this.accessToken = null;
    delete this.axiosInstance.defaults.headers.common['Authorization'];
    if (typeof window !== 'undefined') {
      localStorage.removeItem('chargee_access_token');
    }
  }

  async login(email: string, password: string): Promise<LoginResponse> {
    try {
      const response = await this.axiosInstance.post<LoginResponse>('/auth/login', {
        email,
        password,
      });
      
      if (response.data.accessToken) {
        this.setAccessToken(response.data.accessToken);
      }
      
      return response.data;
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    }
  }

  async getGroups(): Promise<GroupsResponse> {
    try {
      const response = await this.axiosInstance.get<GroupsResponse>('/groups');
      return response.data;
    } catch (error) {
      console.error('Get groups error:', error);
      throw error;
    }
  }

  async getAddresses(groupUuid: string): Promise<AddressesResponse> {
    try {
      const response = await this.axiosInstance.get<AddressesResponse>(
        `/groups/${groupUuid}/addresses`
      );
      return response.data;
    } catch (error) {
      console.error('Get addresses error:', error);
      throw error;
    }
  }

  async getEnergyData(addressUuid: string, date: string): Promise<EnergyDataResponse> {
    try {
      const response = await this.axiosInstance.get<EnergyDataResponse>(
        `/addresses/${addressUuid}/electricity/p4/15min`,
        {
          params: { date },
        }
      );
      return response.data;
    } catch (error) {
      console.error('Get energy data error:', error);
      throw error;
    }
  }

  isAuthenticated(): boolean {
    return !!this.accessToken;
  }
}

export const chargeeApi = new ChargeeApiClient();

