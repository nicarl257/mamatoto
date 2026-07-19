// Generic "FitPro" BLE band protocol - used by a huge range of cheap clone fitness
// bands (this project's own device shows up in Gadgetbridge as "716"/HW LT716).
// Verified against Gadgetbridge source, not guessed:
//   service/devices/fitpro/FitProDeviceSupport.java - craftData()/sendAck()/handleHR()
//   devices/fitpro/FitProConstants.java             - command bytes + real example packets
//
// Much simpler than the Xiaomi Redmi Watch protocol this replaced: plain BLE GATT
// (Nordic UART Service), no auth handshake, no encryption, no protobuf - just an
// 8-byte header + payload, no checksum field at all.
//
// Pure logic - no RN/BLE imports here, unit-tested with plain Jest.

const DATA_HEADER = 0xcd;
const DATA_HEADER_ACK = 0xdc;

const CMD_GROUP_GENERAL = 0x12;
const CMD_HEART_RATE_MEASUREMENT = 0x18; // on/off
const VALUE_ON = 0x01;

const CMD_GROUP_RECEIVE_SPORTS_DATA = 0x15;
const RX_HEART_RATE_DATA = 0x0e;

// craftData(commandGroup, command, data): FitProDeviceSupport.craftData().
// [0]=header [1-2]=fullLen(BE) [3]=commandGroup [4]=0x01(delimiter) [5]=command
// [6-7]=data.length(BE) [8..]=data
function craftData(commandGroup, command, data = new Uint8Array(0)) {
  const TEMPLATE_LEN = 8;
  const result = new Uint8Array(TEMPLATE_LEN + data.length);
  result[0] = DATA_HEADER;
  const fullLen = TEMPLATE_LEN + data.length - 3;
  result[1] = (fullLen >> 8) & 0xff;
  result[2] = fullLen & 0xff;
  result[3] = commandGroup;
  result[4] = 0x01;
  result[5] = command;
  result[6] = (data.length >> 8) & 0xff;
  result[7] = data.length & 0xff;
  result.set(data, 8);
  return result;
}

// Triggers a fresh measurement - heart rate, blood pressure, and SpO2 all come back
// together in one response (see parseIncomingPacket below), not separate requests.
function buildHeartRateMeasurementTrigger() {
  return craftData(CMD_GROUP_GENERAL, CMD_HEART_RATE_MEASUREMENT, new Uint8Array([VALUE_ON]));
}

// FitProDeviceSupport.sendAck(): the band expects every data packet it sends to be
// acked, echoing back the received packet's own commandGroup/length/command fields.
function buildAck(commandGroup, lengthHigh, lengthLow, command) {
  const size = (((lengthHigh & 0xff) << 8) | (lengthLow & 0xff)) + 3;
  return new Uint8Array([
    DATA_HEADER_ACK, 0, 5, commandGroup & 0xff, 1, (size >> 8) & 0xff, size & 0xff, 1,
  ]);
}

// Decodes an incoming RX notification. Returns null for anything shorter than a
// valid header. For heart-rate/BP/SpO2 measurement packets (FitProDeviceSupport.
// handleHR()), returns the parsed vitals plus the ack that must be sent back -
// caller (the RN transport layer) is responsible for actually writing that ack.
function parseIncomingPacket(value) {
  if (value.length < 8) return null;

  const header = value[0];
  const commandGroup = value[3];
  const command = value[5];

  if (header !== DATA_HEADER) {
    return { type: 'other', ack: null, vitals: null };
  }

  if (commandGroup === CMD_GROUP_RECEIVE_SPORTS_DATA && command === RX_HEART_RATE_DATA) {
    const ack = buildAck(commandGroup, value[1], value[2], command);
    if (value.length < 20) {
      return { type: 'measurement', ack, vitals: null };
    }

    const heartRate = value[19];
    if (!(heartRate > 0)) {
      // FitProDeviceSupport.handleHR() itself discards zero/invalid heart rate
      // readings entirely (still acks, just doesn't report vitals).
      return { type: 'measurement', ack, vitals: null };
    }

    const bloodPressureSystolic = value[17];
    const bloodPressureDiastolic = value[18];

    // SpO2 is at value[16], NOT value[13] as Gadgetbridge's handleHR() reads it.
    // handleHR() has an upstream bug: it takes spo2 from value[13] while also
    // reading a 4-byte timestamp from value[12..15], so byte 13 sits inside that
    // timestamp. The timestamp is seconds-since-midnight (handleHR(int seconds,..)
    // adds it to a midnight Calendar), so it maxes at 86400 = 0x00015180 - meaning
    // value[12] is always 0x00 and value[13] is only ever 0x00 or 0x01. Reading it
    // as SpO2 yields 0% or 1% forever, which is why this showed blank on-device.
    // value[16] completes the contiguous vitals block [16]=SpO2 [17]=systolic
    // [18]=diastolic [19]=HR, and is 0x62=98% in the real captured packet.
    const spo2Raw = value[16];

    return {
      type: 'measurement',
      ack,
      vitals: {
        heartRate,
        bloodPressureSystolic: bloodPressureSystolic > 0 ? bloodPressureSystolic : undefined,
        bloodPressureDiastolic: bloodPressureDiastolic > 0 ? bloodPressureDiastolic : undefined,
        // Guard the range rather than just >0: SpO2 is only physiologically
        // meaningful in this band, and it keeps a misparse from surfacing as a
        // plausible-looking clinical number.
        bloodOxygen: spo2Raw >= 70 && spo2Raw <= 100 ? spo2Raw : undefined,
      },
    };
  }

  return { type: 'other', ack: null, vitals: null };
}

module.exports = {
  DATA_HEADER,
  DATA_HEADER_ACK,
  craftData,
  buildHeartRateMeasurementTrigger,
  buildAck,
  parseIncomingPacket,
};
