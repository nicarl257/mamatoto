const { Buffer } = require('buffer');
const {
  craftData,
  buildHeartRateMeasurementTrigger,
  parseIncomingPacket,
} = require('./fitProProtocol');

function hex(bytes) {
  return Buffer.from(bytes).toString('hex');
}

function hexToBytes(hexStr) {
  return new Uint8Array(Buffer.from(hexStr, 'hex'));
}

describe('craftData', () => {
  it('matches the real example from FitProConstants.java comments: set time command', () => {
    // 0xCD 0x00 0x09 0x12 0x01 0x01 0x00 0x04 0xA5 0x83 0x73 0xDB
    const encoded = craftData(0x12, 0x01, hexToBytes('a583 73db'.replace(/\s/g, '')));
    expect(hex(encoded)).toBe('cd00091201010004a58373db');
  });

  it('matches the real example for "find band": cd 00 06 12 01 0b 00 01 01', () => {
    const encoded = craftData(0x12, 0x0b, new Uint8Array([0x01]));
    expect(hex(encoded)).toBe('cd000612010b000101');
  });

  it('matches the real example for "find phone": 0xcd 0x00 0x05 0x1c 0x01 0x01 0x00 0x00', () => {
    const encoded = craftData(0x1c, 0x01);
    expect(hex(encoded)).toBe('cd00051c01010000');
  });
});

describe('buildHeartRateMeasurementTrigger', () => {
  it('encodes CMD_GROUP_GENERAL(0x12) + CMD_HEART_RATE_MEASUREMENT(0x18) + VALUE_ON', () => {
    const encoded = buildHeartRateMeasurementTrigger();
    expect(hex(encoded)).toBe('cd000612011800 0101'.replace(/ /g, ''));
  });
});

describe('parseIncomingPacket - real captured heart rate/BP/SpO2 example', () => {
  // From FitProConstants.java's comments (a real device's actual response):
  // cd001115010e000c2b04000100014394625c4853
  const REAL_EXAMPLE = 'cd001115010e000c2b04000100014394625c4853';

  it('recognizes it as a measurement packet on the right commandGroup/command', () => {
    const value = hexToBytes(REAL_EXAMPLE);
    const result = parseIncomingPacket(value);
    expect(result.type).toBe('measurement');
  });

  it('extracts heart rate = 83 from byte[19] = 0x53', () => {
    const value = hexToBytes(REAL_EXAMPLE);
    const { vitals } = parseIncomingPacket(value);
    expect(vitals.heartRate).toBe(0x53);
  });

  it('extracts blood pressure systolic/diastolic from bytes[17]/[18]', () => {
    const value = hexToBytes(REAL_EXAMPLE);
    const { vitals } = parseIncomingPacket(value);
    expect(vitals.bloodPressureSystolic).toBe(0x5c);
    expect(vitals.bloodPressureDiastolic).toBe(0x48);
  });

  it('builds the correct ack for this exact packet (length bytes = 0x00,0x11 -> size 0x14)', () => {
    const value = hexToBytes(REAL_EXAMPLE);
    const { ack } = parseIncomingPacket(value);
    // sendAck(commandGroup=0x15, lengthHigh=value[1]=0x00, lengthLow=value[2]=0x11, command=value[5]=0x0e)
    // size = (0x00<<8 | 0x11) + 3 = 20 = 0x0014
    expect(hex(ack)).toBe('dc000515010014 01'.replace(/ /g, ''));
  });
});

describe('parseIncomingPacket - edge cases', () => {
  it('returns null for a buffer shorter than a valid header', () => {
    expect(parseIncomingPacket(new Uint8Array([0xcd, 0x00]))).toBeNull();
  });

  it('discards a heart-rate-shaped packet with heartRate=0 (matches handleHR()\'s own check)', () => {
    const value = craftData(0x15, 0x0e, new Uint8Array(12).fill(0)); // all-zero payload -> heartRate byte is 0
    const result = parseIncomingPacket(value);
    expect(result.type).toBe('measurement');
    expect(result.vitals).toBeNull();
    expect(result.ack).not.toBeNull(); // still acked even when discarded, per source
  });

  it('classifies non-measurement packets as "other" with no ack', () => {
    const value = craftData(0x1a, 0x02); // an unrelated command/group
    const result = parseIncomingPacket(value);
    expect(result.type).toBe('other');
    expect(result.ack).toBeNull();
  });
});
