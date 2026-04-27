export interface LoomMaster {
    id?: number;         // Frontend ID (optional/legacy)
    loomId?: number;     // Backend DB ID
    loomNo: string;
    wvgShed: string;
    loomType: string;
    loomWidth: string;
    noOfFrames: string;
    ags: string;
    // Previously: section, description, frame, lycra
}

export interface SortMaster {
    id?: number;         // Frontend ID (optional/legacy)
    sortId?: number;     // Backend DB ID
    sortNo: string;

    // Warp Details
    warpCount1: string;
    warpYarnType1: string;
    warpMaterial1: string;
    warpBlendPer1: string;
    warpCount2: string;
    warpYarnType2: string;
    warpMaterial2: string;
    warpBlendPer2: string;

    // Weft Details
    weftCount1: string;
    weftYarnType1: string;
    weftMaterial1: string;
    weftBlendPer1: string;
    weftCount2: string;
    weftYarnType2: string;
    weftMaterial2: string;
    weftBlendPer2: string;
    weftCount3: string;
    weftYarnType3: string;
    weftMaterial3: string;
    weftBlendPer3: string;

    // Technical Specifications
    endsInch1: number;
    endsInch2: number;
    reedCount: string;
    noOfEndsDent: string;
    picksInch1: number;
    picksInch2: number;
    picksInch3: number;
    reedSpace: string;
    weave: string;
    direction: string;
    unsizedGlm: number;
    unsizedGsm: number;
    hsnCode: string;
    remarks: string;
}

export interface ShiftMaster {
    id?: number;         // Frontend ID (optional/legacy)
    shiftId?: number;    // Backend DB ID
    shiftName: string;
    startTime: string;
    startUnit?: string;
    endTime: string;
    endUnit?: string;
}

export interface MasterImportResult<T> {
    success: boolean;
    filename: string;
    rowsImported: number;
    errors: { row: number; message: string }[];
    preview: T[];
}

export interface LoomStatus {
    loomStatusId?: number;
    productionDate: string;
    shift: string;  // Added shift field
    loomNo: number;
    sortNo: string;
    epi?: number;
    ppi?: number;
    description?: string;
    createdAt?: string;
    updatedAt?: string;
    loomShed?: string;
    loomType?: string;
}

export interface LoomStatusWithDetails extends LoomStatus {
    sortDetails?: {
        sortId: number;
        sortNo: string;
        endsInch1?: number;
        picksInch1?: number;
        weave?: string;
        hsnCode?: string;
    };
}

export interface IsoNumberMaster {
    id?: number;
    isoNumber: string;
}
