export type Address = {
    street: string;
    houseNo: string;
    postalCode: string;
    place: string;
};

export type ConverterControl = 'grid' | 'own' | '';

/** Everything the user types into the wizard; it never leaves the browser. */
export type PackFormState = {
    technical: {
        objectType: string;
        parcelNo: string;
        cadastralMunicipality: string;
        plantName: string;
        plantPurpose: string;
        generatorCount: string;
        sngKva: string;
        pngKw: string;
        ungKv: string;
        ingA: string;
        cosPhi: string;
        frequencyHz: string;
        certificate: string;
        contractorName: string;
        conditionsNo: string;
        conditionsDate: string;
        converterControl: ConverterControl;
    };
    personal: {
        lastName: string;
        fatherName: string;
        firstName: string;
        jmb: string;
        phone: string;
        email: string;
        residence: Address;
        objectAddress: Address;
    };
    connection: {
        meterNo: string;
        billingPointNo: string;
        plannedConnection: string;
        place: string;
        date: string;
    };
    saveDraft: boolean;
};

export function emptyAddress(): Address {
    return { street: '', houseNo: '', postalCode: '', place: '' };
}
