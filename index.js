require('dotenv').config();

const express = require("express");
const app = express();

// 🌐 Servidor web
app.get("/", (req, res) => {
    res.send("Bot KNB está online!");
});

app.listen(3000, () => {
    console.log("Servidor web rodando!");
});

const {
    Client,
    GatewayIntentBits,
    PermissionsBitField,
    EmbedBuilder,
    SlashCommandBuilder,
    REST,
    Routes
} = require('discord.js');

const fs = require('fs');

const TOKEN = process.env.TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;
const LOG_CHANNEL_ID = process.env.LOG_CHANNEL_ID;

// ⚙️ CONFIGURAÇÕES
const STRIKE_MUTE = 3;
const STRIKE_KICK = 5;
const STRIKE_BAN = 7;

const MUTE_TIME = 10 * 60 * 1000; // 10 minutos

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers
    ]
});

// 📦 DATABASE

let db = {};

try {
    db = require('./database.json');
} catch {
    db = {};
}

function saveDB() {
    fs.writeFileSync('./database.json', JSON.stringify(db, null, 2));
}

function isStaff(member) {
    return member.permissions.has(
        PermissionsBitField.Flags.KickMembers
    );
}

// 📌 COMANDOS

const commands = [

new SlashCommandBuilder()
.setName('strike')
.setDescription('Aplicar strike')
.addUserOption(opt =>
    opt.setName('usuario')
    .setDescription('Usuário')
    .setRequired(true)
)
.addIntegerOption(opt =>
    opt.setName('quantidade')
    .setDescription('Quantidade de strikes')
)
.addStringOption(opt =>
    opt.setName('motivo')
    .setDescription('Motivo')
),

new SlashCommandBuilder()
.setName('perfil')
.setDescription('Ver perfil')
.addUserOption(opt =>
    opt.setName('usuario')
),

new SlashCommandBuilder()
.setName('removestrike')
.setDescription('Remover strike')
.addUserOption(opt =>
    opt.setName('usuario')
    .setRequired(true)
)
.addIntegerOption(opt =>
    opt.setName('numero')
    .setRequired(true)
),

new SlashCommandBuilder()
.setName('clearstrikes')
.setDescription('Limpar strikes')
.addUserOption(opt =>
    opt.setName('usuario')
    .setRequired(true)
)

];

const rest = new REST({ version: '10' }).setToken(TOKEN);

// 📌 Registrar comandos

(async () => {

    await rest.put(
        Routes.applicationGuildCommands(
            CLIENT_ID,
            GUILD_ID
        ),
        { body: commands }
    );

    console.log("Comandos registrados");

})();

// 🤖 ONLINE

client.once('clientReady', () => {

    console.log(`Bot online como ${client.user.tag}`);

});

// 📢 LOG

function sendLog(embed) {

    const channel =
        client.channels.cache.get(LOG_CHANNEL_ID);

    if (channel)
        channel.send({ embeds: [embed] });

}

// ⚙️ INTERAÇÕES

client.on('interactionCreate', async interaction => {

if (!interaction.isChatInputCommand()) return;

const member = interaction.member;

if (!isStaff(member)) {

return interaction.reply({
content: "Sem permissão",
ephemeral: true
});

}

// ⚠️ STRIKE

if (interaction.commandName === "strike") {

const user =
interaction.options.getUser('usuario');

const quantidade =
interaction.options.getInteger('quantidade') || 1;

const motivo =
interaction.options.getString('motivo')
|| "Sem motivo";

const memberTarget =
await interaction.guild.members.fetch(user.id);

if (!db[user.id])
db[user.id] = {
strikes: [],
removidos: [],
punicoes: []
};

// ➕ adicionar múltiplos strikes

for (let i = 0; i < quantidade; i++) {

db[user.id].strikes.push({

motivo,
staffTag: interaction.user.tag,
staffId: interaction.user.id,
data: new Date().toLocaleString()

});

}

const total =
db[user.id].strikes.length;

// 🔇 MUTE

if (total >= STRIKE_MUTE &&
total < STRIKE_KICK) {

if (memberTarget.moderatable) {

await memberTarget.timeout(
MUTE_TIME,
`Atingiu ${total} strikes`
);

db[user.id].punicoes.push({
tipo: "Mute automático",
data: new Date().toLocaleString(),
motivo: `${total} strikes`
});

}

}

// 👢 KICK

if (total >= STRIKE_KICK &&
total < STRIKE_BAN) {

if (memberTarget.kickable) {

await memberTarget.kick(
`Atingiu ${total} strikes`
);

db[user.id].punicoes.push({
tipo: "Kick automático",
data: new Date().toLocaleString(),
motivo: `${total} strikes`
});

}

}

// 🚫 BAN

if (total >= STRIKE_BAN) {

if (memberTarget.bannable) {

await memberTarget.ban({
reason:
`Atingiu ${total} strikes`
});

db[user.id].punicoes.push({
tipo: "Ban automático",
data: new Date().toLocaleString(),
motivo: `${total} strikes`
});

}

}

saveDB();

const embed =
new EmbedBuilder()
.setTitle("⚠️ Strike aplicado")
.setColor(0xff0000)
.addFields(
{
name: "Usuário",
value: user.tag
},
{
name: "Quantidade",
value: String(quantidade)
},
{
name: "Total",
value: String(total)
}
);

await interaction.reply({
embeds: [embed]
});

sendLog(embed);

}

// 👤 PERFIL

if (interaction.commandName === "perfil") {

const user =
interaction.options.getUser('usuario')
|| interaction.user;

if (!db[user.id])
db[user.id] = {
strikes: [],
removidos: [],
punicoes: []
};

const strikes =
db[user.id].strikes;

const punicoes =
db[user.id].punicoes || [];

const listaStrikes =
strikes.length
? strikes.map((s, i) =>
`**${i + 1}. ${s.motivo}**
👮 ${s.staffTag}
📅 ${s.data}`
).join("\n\n")
: "Nenhum strike";

const listaPunicoes =
punicoes.length
? punicoes.map((p, i) =>
`**${i + 1}. ${p.tipo}**
📅 ${p.data}
📌 ${p.motivo}`
).join("\n\n")
: "Nenhuma punição";

const embed =
new EmbedBuilder()
.setTitle(`📄 Perfil de ${user.tag}`)
.setColor(0x00aaff)
.addFields(
{
name: "Total Strikes",
value: String(strikes.length)
},
{
name: "Histórico",
value: listaStrikes
},
{
name: "Punições",
value: listaPunicoes
}
);

interaction.reply({
embeds: [embed]
});

}

// ❌ REMOVER STRIKE

if (interaction.commandName === "removestrike") {

const user =
interaction.options.getUser('usuario');

const index =
interaction.options.getInteger('numero') - 1;

if (!db[user.id] ||
!db[user.id].strikes[index]) {

return interaction.reply({
content: "Strike inválido",
ephemeral: true
});

}

db[user.id].strikes.splice(index, 1);

saveDB();

interaction.reply(
`Strike removido de ${user.tag}`
);

}

// 🧹 CLEAR

if (interaction.commandName === "clearstrikes") {

const user =
interaction.options.getUser('usuario');

db[user.id] = {
strikes: [],
removidos: [],
punicoes: []
};

saveDB();

interaction.reply(
`Strikes de ${user.tag} limpos`
);

}

});

client.login(TOKEN);